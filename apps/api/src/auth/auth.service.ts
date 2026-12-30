import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AuthPortal,
  Prisma,
  UserAccountType,
  UserStatus,
  VerificationChannel,
  VerificationPurpose,
  type User,
} from '@prisma/client';
import type {
  AdminLoginResponse,
  AuthResponse,
  AuthSessionSummary,
  AuthUser,
  ClientApplication,
  MfaSetupResponse,
  VerificationRequestResponse,
} from '@dukaamo/types';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { invalidateSessionCache } from './auth.guard';
import {
  buildOtpAuthUri,
  decryptSensitiveText,
  encryptSensitiveText,
  generateBackupCodes,
  generateNumericOtp,
  generateOpaqueToken,
  generateTotpSecret,
  hashPassword,
  hashSecretToken,
  maskIdentifier,
  normalizeEmail,
  normalizePhone,
  safeEqualHex,
  verifyPassword,
  verifyTotpCode,
} from './crypto.util';
import type {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  RequestVerificationDto,
  ResetPasswordDto,
  VerifyAdminMfaDto,
  VerifyCodeDto,
} from './dto/auth.dto';

export type RequestMeta = {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type AdminMfaChallengePayload = {
  sub: string;
  typ: 'admin_mfa';
};

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const OTP_TTL_MINUTES = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly platformService: PlatformService,
    @Optional() private readonly rbacService?: RbacService,
  ) {}

  private get accessSecret(): string {
    return this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
  }

  private get refreshSecret(): string {
    return this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
  }

  private get mfaKey(): string {
    return this.configService.getOrThrow<string>('MFA_ENCRYPTION_KEY');
  }

  private get accessTtlSeconds(): number {
    return Number(this.configService.get<number | string>('JWT_ACCESS_TTL_SECONDS', 900)) || 900;
  }

  private get refreshTtlSeconds(): number {
    return (
      Number(this.configService.get<number | string>('JWT_REFRESH_TTL_SECONDS', 2_592_000)) ||
      2_592_000
    );
  }

  private get exposeDebugOtp(): boolean {
    return (
      this.configService.get<string>('NODE_ENV') !== 'production' &&
      this.configService.get<string>('AUTH_DEBUG_OTP') === 'true'
    );
  }

  toAuthUser(user: User): AuthUser {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      accountType: user.accountType,
      status: user.status,
      locale: user.locale === 'so' ? 'so' : 'en',
      mfaEnabled: user.mfaEnabled,
      emailVerified: user.emailVerifiedAt !== null,
      phoneVerified: user.phoneVerifiedAt !== null,
      createdAt: user.createdAt.toISOString(),
    };
  }

  private async logSecurityEvent(params: {
    userId?: string | null;
    eventType: string;
    severity?: 'info' | 'warn' | 'critical';
    portal?: AuthPortal;
    meta: RequestMeta;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.prisma.securityEvent
      .create({
        data: {
          userId: params.userId ?? null,
          eventType: params.eventType,
          severity: params.severity ?? 'info',
          portal: params.portal ?? null,
          ipAddress: params.meta.ipAddress ?? null,
          userAgent: params.meta.userAgent ?? null,
          correlationId: params.meta.correlationId ?? null,
          metadata: (params.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      })
      .catch(() => undefined);
  }

  private async createVerificationChallenge(params: {
    userId: string;
    channel: VerificationChannel;
    purpose: VerificationPurpose;
    target: string;
  }): Promise<{ challengeId: string; code: string; expiresAt: Date }> {
    const code = generateNumericOtp(6);
    const codeHash = hashSecretToken(`${params.purpose}:${params.target}:${code}`, this.refreshSecret);
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60_000);

    const challenge = await this.prisma.verificationChallenge.create({
      data: {
        userId: params.userId,
        channel: params.channel,
        purpose: params.purpose,
        target: params.target,
        codeHash,
        expiresAt,
      },
    });

    return { challengeId: challenge.id, code, expiresAt };
  }

  private async issueSessionTokens(params: {
    user: User;
    portal: AuthPortal;
    deviceName?: string;
    clientApp?: string;
    meta: RequestMeta;
  }): Promise<AuthResponse> {
    const rawRefreshToken = generateOpaqueToken(48);
    const refreshTokenHash = hashSecretToken(rawRefreshToken, this.refreshSecret);
    const expiresAt = new Date(Date.now() + this.refreshTtlSeconds * 1000);

    const session = await this.prisma.session.create({
      data: {
        userId: params.user.id,
        portal: params.portal,
        familyId: randomUUID(),
        refreshTokenHash,
        deviceName: params.deviceName ?? null,
        clientApp: params.clientApp ?? null,
        ipAddress: params.meta.ipAddress ?? null,
        userAgent: params.meta.userAgent ?? null,
        lastUsedAt: new Date(),
        expiresAt,
      },
    });

    const portalClaim = params.portal === AuthPortal.ADMIN ? 'admin' : 'marketplace';
    const accessToken = await this.jwtService.signAsync(
      {
        sub: params.user.id,
        sid: session.id,
        portal: portalClaim,
        accountType: params.user.accountType,
        typ: 'access',
      },
      {
        secret: this.accessSecret,
        expiresIn: this.accessTtlSeconds,
      },
    );

    return {
      user: this.toAuthUser(params.user),
      accessToken,
      refreshToken: rawRefreshToken,
      expiresInSeconds: this.accessTtlSeconds,
      sessionId: session.id,
    };
  }

  private async findUserByIdentifier(identifier: string): Promise<{ user: User | null; normalized: string; isEmail: boolean }> {
    const trimmed = identifier.trim();
    const isEmail = trimmed.includes('@');
    const normalized = isEmail ? normalizeEmail(trimmed) : normalizePhone(trimmed);

    const user = await this.prisma.user.findUnique({
      where: isEmail ? { email: normalized } : { phone: normalized },
    });

    return { user, normalized, isEmail };
  }

  private async verifyMfaOrBackupCode(user: User, candidateCode: string): Promise<boolean> {
    const trimmed = candidateCode.trim().toUpperCase();
    if (user.mfaSecretEncrypted) {
      const secret = decryptSensitiveText(user.mfaSecretEncrypted, this.mfaKey);
      if (verifyTotpCode(secret, trimmed)) {
        return true;
      }
    }

    if (Array.isArray(user.mfaBackupCodesHash)) {
      const hashes = user.mfaBackupCodesHash.filter((item): item is string => typeof item === 'string');
      const candidateHash = hashSecretToken(trimmed, this.refreshSecret);
      const matchIndex = hashes.findIndex((stored) => safeEqualHex(stored, candidateHash));
      if (matchIndex !== -1) {
        const remaining = hashes.filter((_, idx) => idx !== matchIndex);
        await this.prisma.user.update({
          where: { id: user.id },
          data: { mfaBackupCodesHash: remaining as Prisma.InputJsonValue },
        });
        return true;
      }
    }

    return false;
  }

  private async verifyPasswordWithLockout(
    user: User | null,
    password: string,
    portal: AuthPortal,
    meta: RequestMeta,
  ): Promise<User> {
    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid identifier or password',
      });
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      await this.logSecurityEvent({
        userId: user.id,
        eventType: 'LOGIN_BLOCKED_LOCKED',
        severity: 'warn',
        portal,
        meta,
      });
      throw new HttpException(
        {
          code: 'ACCOUNT_LOCKED',
          message: 'Account temporarily locked after repeated failed login attempts',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000) : null,
        },
      });

      await this.logSecurityEvent({
        userId: user.id,
        eventType: shouldLock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        severity: shouldLock ? 'warn' : 'info',
        portal,
        meta,
        metadata: { attempts: nextAttempts },
      });

      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid identifier or password',
      });
    }

    return user;
  }

  async register(dto: RegisterDto, meta: RequestMeta): Promise<AuthResponse> {
    const email = dto.email ? normalizeEmail(dto.email) : undefined;
    const phone = dto.phone ? normalizePhone(dto.phone) : undefined;

    if (!email && !phone) {
      throw new BadRequestException({
        code: 'EMAIL_OR_PHONE_REQUIRED',
        message: 'At least an email address or phone number is required',
      });
    }

    const accountType: UserAccountType =
      dto.accountType === 'SELLER' ? UserAccountType.SELLER : UserAccountType.CUSTOMER;

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
    });

    if (existing) {
      throw new ConflictException({
        code: 'ACCOUNT_ALREADY_EXISTS',
        message: 'An account with this email or phone number already exists',
      });
    }

    const passwordHash = await hashPassword(dto.password);
    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email: email ?? null,
        phone: phone ?? null,
        passwordHash,
        accountType,
        status: UserStatus.PENDING_VERIFICATION,
        locale: dto.locale ?? 'en',
      },
    });

    if (this.rbacService) {
      await this.rbacService.assignBaselineRoleForUser(user.id, accountType).catch(() => undefined);
    }

    const channel = phone ? VerificationChannel.PHONE : VerificationChannel.EMAIL;
    const purpose = phone ? VerificationPurpose.PHONE_VERIFY : VerificationPurpose.EMAIL_VERIFY;
    const target = phone ?? email!;
    const challenge = await this.createVerificationChallenge({
      userId: user.id,
      channel,
      purpose,
      target,
    });

    const authResponse = await this.issueSessionTokens({
      user,
      portal: AuthPortal.MARKETPLACE,
      deviceName: dto.deviceName,
      clientApp: dto.clientApp ?? 'marketplace-web',
      meta,
    });

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'REGISTER_SUCCESS',
      portal: AuthPortal.MARKETPLACE,
      meta,
      metadata: { accountType, target: maskIdentifier(target) },
    });

    await this.platformService
      .recordAuditLog({
        actorId: user.id,
        actorRole: user.accountType,
        action: 'USER_REGISTERED',
        resource: 'users',
        resourceId: user.id,
        afterState: { accountType: user.accountType, locale: user.locale },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      })
      .catch(() => undefined);

    return {
      ...authResponse,
      verificationRequired: true,
      ...(this.exposeDebugOtp ? { devOtpPreview: challenge.code } : {}),
    };
  }

  async loginMarketplace(dto: LoginDto, meta: RequestMeta): Promise<AuthResponse> {
    const { user: found } = await this.findUserByIdentifier(dto.identifier);
    const user = await this.verifyPasswordWithLockout(
      found,
      dto.password,
      AuthPortal.MARKETPLACE,
      meta,
    );

    if (user.accountType === UserAccountType.ADMIN) {
      await this.logSecurityEvent({
        userId: user.id,
        eventType: 'PORTAL_BOUNDARY_BLOCKED',
        severity: 'warn',
        portal: AuthPortal.MARKETPLACE,
        meta,
      });
      throw new ForbiddenException({
        code: 'ADMIN_PORTAL_REQUIRED',
        message: 'Administrator accounts must sign in through the isolated Admin Portal',
      });
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DEACTIVATED) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Account is suspended or deactivated',
      });
    }

    if (user.mfaEnabled) {
      if (!dto.totpCode) {
        throw new UnauthorizedException({
          code: 'MFA_REQUIRED',
          message: 'Two-factor authentication code is required',
        });
      }
      const mfaOk = await this.verifyMfaOrBackupCode(user, dto.totpCode);
      if (!mfaOk) {
        await this.logSecurityEvent({
          userId: user.id,
          eventType: 'MFA_FAILED',
          severity: 'warn',
          portal: AuthPortal.MARKETPLACE,
          meta,
        });
        throw new UnauthorizedException({
          code: 'INVALID_MFA_CODE',
          message: 'Invalid two-factor authentication code',
        });
      }
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'LOGIN_SUCCESS',
      portal: AuthPortal.MARKETPLACE,
      meta,
    });

    return this.issueSessionTokens({
      user: updatedUser,
      portal: AuthPortal.MARKETPLACE,
      deviceName: dto.deviceName,
      clientApp: dto.clientApp ?? 'marketplace-web',
      meta,
    });
  }

  async loginAdmin(dto: LoginDto, meta: RequestMeta): Promise<AdminLoginResponse> {
    const { user: found } = await this.findUserByIdentifier(dto.identifier);
    const user = await this.verifyPasswordWithLockout(found, dto.password, AuthPortal.ADMIN, meta);

    if (user.accountType !== UserAccountType.ADMIN) {
      await this.logSecurityEvent({
        userId: user.id,
        eventType: 'ADMIN_PORTAL_UNAUTHORIZED_ACCOUNT',
        severity: 'warn',
        portal: AuthPortal.ADMIN,
        meta,
      });
      throw new ForbiddenException({
        code: 'ADMIN_PORTAL_ONLY',
        message: 'Only authorized platform administrator accounts may access Admin Portal',
      });
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DEACTIVATED) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Administrator account is suspended or deactivated',
      });
    }

    const explicitMfa = this.configService.get<string>('ADMIN_MFA_REQUIRED');
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    const mfaRequired =
      explicitMfa !== undefined
        ? explicitMfa.toLowerCase() === 'true'
        : nodeEnv !== 'development';

    if (!mfaRequired) {
      const updatedUser = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      });

      await this.logSecurityEvent({
        userId: user.id,
        eventType: 'ADMIN_LOGIN_SUCCESS',
        portal: AuthPortal.ADMIN,
        meta,
        metadata: { mfaBypassedForTesting: true },
      });

      await this.platformService
        .recordAuditLog({
          actorId: user.id,
          actorRole: user.accountType,
          action: 'ADMIN_SESSION_ISSUED',
          resource: 'sessions',
          afterState: { mfaRequired: false },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          correlationId: meta.correlationId,
        })
        .catch(() => undefined);

      const authResponse = await this.issueSessionTokens({
        user: updatedUser,
        portal: AuthPortal.ADMIN,
        deviceName: dto.deviceName,
        clientApp: 'admin-web',
        meta,
      });

      return {
        mfaRequired: false,
        ...authResponse,
      };
    }

    const challengeToken = await this.jwtService.signAsync(
      { sub: user.id, typ: 'admin_mfa' } satisfies AdminMfaChallengePayload,
      { secret: this.accessSecret, expiresIn: 300 },
    );

    if (!user.mfaEnabled) {
      const secret = generateTotpSecret();
      const backupCodes = generateBackupCodes(8);
      const encrypted = encryptSensitiveText(secret, this.mfaKey);
      const backupHashes = backupCodes.map((code) => hashSecretToken(code, this.refreshSecret));

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          mfaSecretEncrypted: encrypted,
          mfaBackupCodesHash: backupHashes as Prisma.InputJsonValue,
        },
      });

      return {
        mfaRequired: true,
        mfaSetupRequired: true,
        challengeToken,
        otpauthUri: buildOtpAuthUri({
          issuer: 'DUKAAMO Admin',
          accountLabel: user.email ?? user.phone ?? user.id,
          secret,
        }),
        manualSecret: secret,
      };
    }

    return {
      mfaRequired: true,
      challengeToken,
    };
  }

  async verifyAdminMfa(dto: VerifyAdminMfaDto, meta: RequestMeta): Promise<AuthResponse> {
    let payload: AdminMfaChallengePayload;
    try {
      payload = await this.jwtService.verifyAsync<AdminMfaChallengePayload>(dto.challengeToken, {
        secret: this.accessSecret,
      });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_MFA_CHALLENGE',
        message: 'MFA challenge token is invalid or expired',
      });
    }

    if (payload.typ !== 'admin_mfa' || !payload.sub) {
      throw new UnauthorizedException({
        code: 'INVALID_MFA_CHALLENGE',
        message: 'Invalid MFA challenge payload',
      });
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.accountType !== UserAccountType.ADMIN) {
      throw new ForbiddenException({
        code: 'ADMIN_PORTAL_ONLY',
        message: 'Administrator account required',
      });
    }

    const valid = await this.verifyMfaOrBackupCode(user, dto.code);
    if (!valid) {
      await this.logSecurityEvent({
        userId: user.id,
        eventType: 'ADMIN_MFA_FAILED',
        severity: 'warn',
        portal: AuthPortal.ADMIN,
        meta,
      });
      throw new UnauthorizedException({
        code: 'INVALID_MFA_CODE',
        message: 'Invalid MFA verification code',
      });
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        mfaEnabled: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'ADMIN_LOGIN_SUCCESS',
      portal: AuthPortal.ADMIN,
      meta,
    });

    await this.platformService
      .recordAuditLog({
        actorId: user.id,
        actorRole: user.accountType,
        action: 'ADMIN_SESSION_ISSUED',
        resource: 'sessions',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      })
      .catch(() => undefined);

    return this.issueSessionTokens({
      user: updatedUser,
      portal: AuthPortal.ADMIN,
      deviceName: dto.deviceName,
      clientApp: 'admin-web',
      meta,
    });
  }

  async refreshSession(rawRefreshToken: string | undefined, meta: RequestMeta): Promise<AuthResponse> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_MISSING',
        message: 'Refresh token is required',
      });
    }

    const tokenHash = hashSecretToken(rawRefreshToken, this.refreshSecret);
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: true },
    });

    if (!session) {
      const reusedSession = await this.prisma.session.findFirst({
        where: { previousTokenHash: tokenHash },
      });

      if (reusedSession) {
        await this.prisma.session.updateMany({
          where: { familyId: reusedSession.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokeReason: 'REFRESH_TOKEN_REUSE_DETECTED' },
        });
        invalidateSessionCache();
        await this.logSecurityEvent({
          userId: reusedSession.userId,
          eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
          severity: 'critical',
          portal: reusedSession.portal,
          meta,
          metadata: { familyId: reusedSession.familyId },
        });
        throw new UnauthorizedException({
          code: 'TOKEN_REUSE_DETECTED',
          message: 'Refresh token reuse detected; session family revoked',
        });
      }

      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid',
      });
    }

    if (session.revokedAt !== null) {
      await this.prisma.session.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'REVOKED_SESSION_REUSE' },
      });
      invalidateSessionCache();
      await this.logSecurityEvent({
        userId: session.userId,
        eventType: 'REFRESH_TOKEN_REUSE_DETECTED',
        severity: 'critical',
        portal: session.portal,
        meta,
        metadata: { familyId: session.familyId },
      });
      throw new UnauthorizedException({
        code: 'TOKEN_REUSE_DETECTED',
        message: 'Session has already been revoked',
      });
    }

    if (session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token has expired',
      });
    }

    if (
      session.user.status === UserStatus.SUSPENDED ||
      session.user.status === UserStatus.DEACTIVATED
    ) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Account is suspended or deactivated',
      });
    }

    const nextRawRefreshToken = generateOpaqueToken(48);
    const nextRefreshTokenHash = hashSecretToken(nextRawRefreshToken, this.refreshSecret);
    const nextExpiresAt = new Date(Date.now() + this.refreshTtlSeconds * 1000);

    await this.prisma.session.update({
      where: { id: session.id },
      data: {
        previousTokenHash: session.refreshTokenHash,
        refreshTokenHash: nextRefreshTokenHash,
        lastUsedAt: new Date(),
        expiresAt: nextExpiresAt,
      },
    });

    const portalClaim = session.portal === AuthPortal.ADMIN ? 'admin' : 'marketplace';
    const accessToken = await this.jwtService.signAsync(
      {
        sub: session.user.id,
        sid: session.id,
        portal: portalClaim,
        accountType: session.user.accountType,
        typ: 'access',
      },
      {
        secret: this.accessSecret,
        expiresIn: this.accessTtlSeconds,
      },
    );

    return {
      user: this.toAuthUser(session.user),
      accessToken,
      refreshToken: nextRawRefreshToken,
      expiresInSeconds: this.accessTtlSeconds,
      sessionId: session.id,
    };
  }

  async logout(params: {
    refreshToken?: string;
    sessionId?: string;
    userId?: string;
    meta: RequestMeta;
  }): Promise<{ success: true }> {
    if (params.sessionId && params.userId) {
      await this.prisma.session.updateMany({
        where: { id: params.sessionId, userId: params.userId, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' },
      });
      invalidateSessionCache(params.sessionId);
      await this.logSecurityEvent({
        userId: params.userId,
        eventType: 'LOGOUT',
        meta: params.meta,
      });
      return { success: true };
    }

    if (params.refreshToken) {
      const tokenHash = hashSecretToken(params.refreshToken, this.refreshSecret);
      const session = await this.prisma.session.findUnique({
        where: { refreshTokenHash: tokenHash },
      });
      if (session && session.revokedAt === null) {
        await this.prisma.session.update({
          where: { id: session.id },
          data: { revokedAt: new Date(), revokeReason: 'USER_LOGOUT' },
        });
        invalidateSessionCache(session.id);
        await this.logSecurityEvent({
          userId: session.userId,
          eventType: 'LOGOUT',
          portal: session.portal,
          meta: params.meta,
        });
      }
    }

    return { success: true };
  }

  async listSessions(userId: string, currentSessionId?: string): Promise<AuthSessionSummary[]> {
    const sessions = await this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    return sessions.map((session) => ({
      id: session.id,
      portal: session.portal === AuthPortal.ADMIN ? 'admin' : 'marketplace',
      deviceName: session.deviceName,
      clientApp: (session.clientApp as ClientApplication | null) ?? null,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      lastUsedAt: session.lastUsedAt?.toISOString() ?? null,
      expiresAt: session.expiresAt.toISOString(),
      createdAt: session.createdAt.toISOString(),
      isCurrent: session.id === currentSessionId,
    }));
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    meta: RequestMeta,
  ): Promise<{ revoked: true }> {
    const updated = await this.prisma.session.updateMany({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
        revokeReason: 'REVOKED_BY_USER',
      },
    });

    if (updated.count === 0) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Active session was not found',
      });
    }

    invalidateSessionCache(sessionId);

    await this.logSecurityEvent({
      userId,
      eventType: 'SESSION_REVOKED',
      meta,
      metadata: { targetSessionId: sessionId },
    });

    return { revoked: true };
  }

  async revokeOtherSessions(
    userId: string,
    currentSessionId: string,
    meta: RequestMeta,
  ): Promise<{ revokedCount: number }> {
    const updated = await this.prisma.session.updateMany({
      where: {
        userId,
        id: { not: currentSessionId },
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
        revokeReason: 'REVOKE_OTHER_SESSIONS',
      },
    });
    invalidateSessionCache();

    await this.logSecurityEvent({
      userId,
      eventType: 'OTHER_SESSIONS_REVOKED',
      meta,
      metadata: { revokedCount: updated.count },
    });

    return { revokedCount: updated.count };
  }

  async requestVerification(
    dto: RequestVerificationDto,
  ): Promise<VerificationRequestResponse> {
    const channel =
      dto.channel === 'PHONE' ? VerificationChannel.PHONE : VerificationChannel.EMAIL;
    const purpose =
      dto.purpose === 'PHONE_VERIFY' || channel === VerificationChannel.PHONE
        ? VerificationPurpose.PHONE_VERIFY
        : VerificationPurpose.EMAIL_VERIFY;

    const target =
      channel === VerificationChannel.EMAIL
        ? normalizeEmail(dto.target)
        : normalizePhone(dto.target);

    const user = await this.prisma.user.findUnique({
      where: channel === VerificationChannel.EMAIL ? { email: target } : { phone: target },
    });

    if (!user) {
      return {
        challengeId: randomUUID(),
        channel: dto.channel,
        purpose,
        expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60_000).toISOString(),
      };
    }

    const challenge = await this.createVerificationChallenge({
      userId: user.id,
      channel,
      purpose,
      target,
    });

    return {
      challengeId: challenge.challengeId,
      channel: dto.channel,
      purpose,
      expiresAt: challenge.expiresAt.toISOString(),
      ...(this.exposeDebugOtp ? { devOtpPreview: challenge.code } : {}),
    };
  }

  async verifyCode(
    dto: VerifyCodeDto,
    meta: RequestMeta,
  ): Promise<{ verified: true; user?: AuthUser }> {
    const channel =
      dto.channel === 'PHONE' ? VerificationChannel.PHONE : VerificationChannel.EMAIL;
    const purpose =
      dto.purpose === 'PHONE_VERIFY' || channel === VerificationChannel.PHONE
        ? VerificationPurpose.PHONE_VERIFY
        : VerificationPurpose.EMAIL_VERIFY;

    const target =
      channel === VerificationChannel.EMAIL
        ? normalizeEmail(dto.target)
        : normalizePhone(dto.target);

    const challenge = await this.prisma.verificationChallenge.findFirst({
      where: {
        target,
        channel,
        purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({
        code: 'VERIFICATION_CODE_EXPIRED',
        message: 'Verification code is invalid or expired',
      });
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException(
        {
          code: 'VERIFICATION_ATTEMPTS_EXCEEDED',
          message: 'Maximum verification attempts exceeded',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const expectedHash = hashSecretToken(
      `${purpose}:${target}:${dto.code.trim()}`,
      this.refreshSecret,
    );

    if (!safeEqualHex(challenge.codeHash, expectedHash)) {
      await this.prisma.verificationChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_CODE',
        message: 'Invalid verification code',
      });
    }

    await this.prisma.verificationChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    if (!challenge.userId) {
      return { verified: true };
    }

    const existingUser = await this.prisma.user.findUnique({ where: { id: challenge.userId } });
    if (!existingUser) {
      return { verified: true };
    }

    const updatedUser = await this.prisma.user.update({
      where: { id: existingUser.id },
      data: {
        ...(channel === VerificationChannel.EMAIL
          ? { emailVerifiedAt: existingUser.emailVerifiedAt ?? new Date() }
          : { phoneVerifiedAt: existingUser.phoneVerifiedAt ?? new Date() }),
        ...(existingUser.status === UserStatus.PENDING_VERIFICATION
          ? { status: UserStatus.ACTIVE }
          : {}),
      },
    });

    await this.logSecurityEvent({
      userId: updatedUser.id,
      eventType: 'ACCOUNT_CHANNEL_VERIFIED',
      meta,
      metadata: { channel },
    });

    return { verified: true, user: this.toAuthUser(updatedUser) };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
    meta: RequestMeta,
  ): Promise<{ accepted: true; expiresAt?: string; devOtpPreview?: string }> {
    const { user, normalized, isEmail } = await this.findUserByIdentifier(dto.identifier);
    if (!user) {
      return { accepted: true };
    }

    const challenge = await this.createVerificationChallenge({
      userId: user.id,
      channel: isEmail ? VerificationChannel.EMAIL : VerificationChannel.PHONE,
      purpose: VerificationPurpose.PASSWORD_RESET,
      target: normalized,
    });

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET_REQUESTED',
      meta,
    });

    return {
      accepted: true,
      expiresAt: challenge.expiresAt.toISOString(),
      ...(this.exposeDebugOtp ? { devOtpPreview: challenge.code } : {}),
    };
  }

  async resetPassword(dto: ResetPasswordDto, meta: RequestMeta): Promise<{ reset: true }> {
    const { user, normalized } = await this.findUserByIdentifier(dto.identifier);
    if (!user) {
      throw new BadRequestException({
        code: 'INVALID_RESET_CODE',
        message: 'Password reset code is invalid or expired',
      });
    }

    const challenge = await this.prisma.verificationChallenge.findFirst({
      where: {
        userId: user.id,
        target: normalized,
        purpose: VerificationPurpose.PASSWORD_RESET,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge || challenge.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException({
        code: 'INVALID_RESET_CODE',
        message: 'Password reset code is invalid or expired',
      });
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException(
        {
          code: 'VERIFICATION_ATTEMPTS_EXCEEDED',
          message: 'Maximum password reset attempts exceeded',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const candidateHash = hashSecretToken(
      `${VerificationPurpose.PASSWORD_RESET}:${normalized}:${dto.code.trim()}`,
      this.refreshSecret,
    );

    if (!safeEqualHex(challenge.codeHash, candidateHash)) {
      await this.prisma.verificationChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException({
        code: 'INVALID_RESET_CODE',
        message: 'Password reset code is invalid or expired',
      });
    }

    const nextHash = await hashPassword(dto.newPassword);

    await this.prisma.$transaction([
      this.prisma.verificationChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordHash: nextHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      this.prisma.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: 'PASSWORD_RESET' },
      }),
    ]);
    invalidateSessionCache();

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'PASSWORD_RESET_COMPLETED',
      meta,
    });

    await this.platformService
      .recordAuditLog({
        actorId: user.id,
        actorRole: user.accountType,
        action: 'PASSWORD_RESET_COMPLETED',
        resource: 'users',
        resourceId: user.id,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        correlationId: meta.correlationId,
      })
      .catch(() => undefined);

    return { reset: true };
  }

  async setupMfa(userId: string): Promise<MfaSetupResponse> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    const secret = generateTotpSecret();
    const backupCodes = generateBackupCodes(8);
    const encrypted = encryptSensitiveText(secret, this.mfaKey);
    const backupHashes = backupCodes.map((code) => hashSecretToken(code, this.refreshSecret));

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        mfaSecretEncrypted: encrypted,
        mfaBackupCodesHash: backupHashes as Prisma.InputJsonValue,
      },
    });

    return {
      secret,
      otpauthUri: buildOtpAuthUri({
        issuer: user.accountType === UserAccountType.ADMIN ? 'DUKAAMO Admin' : 'DUKAAMO',
        accountLabel: user.email ?? user.phone ?? user.id,
        secret,
      }),
      backupCodes,
    };
  }

  async enableMfa(userId: string, code: string, meta: RequestMeta): Promise<{ mfaEnabled: true }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaSecretEncrypted) {
      throw new BadRequestException({
        code: 'MFA_SETUP_REQUIRED',
        message: 'Run MFA setup before enabling two-factor authentication',
      });
    }

    const secret = decryptSensitiveText(user.mfaSecretEncrypted, this.mfaKey);
    if (!verifyTotpCode(secret, code)) {
      throw new BadRequestException({
        code: 'INVALID_MFA_CODE',
        message: 'Invalid verification code',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaEnabled: true },
    });

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'MFA_ENABLED',
      meta,
    });

    return { mfaEnabled: true };
  }

  async disableMfa(userId: string, code: string, meta: RequestMeta): Promise<{ mfaEnabled: false }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'User not found' });
    }

    if (user.accountType === UserAccountType.ADMIN) {
      throw new ForbiddenException({
        code: 'MFA_REQUIRED_FOR_ADMIN',
        message: 'Administrators cannot disable two-factor authentication',
      });
    }

    if (!user.mfaEnabled) {
      return { mfaEnabled: false };
    }

    const valid = await this.verifyMfaOrBackupCode(user, code);
    if (!valid) {
      throw new UnauthorizedException({
        code: 'INVALID_MFA_CODE',
        message: 'Invalid verification code',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaBackupCodesHash: Prisma.JsonNull,
      },
    });

    await this.logSecurityEvent({
      userId: user.id,
      eventType: 'MFA_DISABLED',
      meta,
    });

    return { mfaEnabled: false };
  }
}
