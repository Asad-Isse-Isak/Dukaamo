import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthPortal, UserAccountType, UserStatus } from '@prisma/client';
import request from 'supertest';
import { CorrelationIdMiddleware } from '../common/correlation-id.middleware';
import { AllExceptionsFilter } from '../common/http-exception.filter';
import { configureApp } from '../main';
import { PlatformModule } from '../platform/platform.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { RedisModule } from '../redis/redis.module';
import { RedisService } from '../redis/redis.service';
import { AuthModule } from './auth.module';
import { generateTotpCode, hashPassword } from './crypto.util';

type StoredUser = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  passwordHash: string;
  accountType: UserAccountType;
  status: UserStatus;
  locale: string;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  mfaEnabled: boolean;
  mfaSecretEncrypted: string | null;
  mfaBackupCodesHash: unknown;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredSession = {
  id: string;
  userId: string;
  portal: AuthPortal;
  familyId: string;
  refreshTokenHash: string;
  previousTokenHash: string | null;
  deviceName: string | null;
  clientApp: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  lastUsedAt: Date | null;
  expiresAt: Date;
  revokedAt: Date | null;
  revokeReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredChallenge = {
  id: string;
  userId: string | null;
  channel: string;
  purpose: string;
  target: string;
  codeHash: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
};

function createInMemoryPrisma() {
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, StoredSession>();
  const challenges = new Map<string, StoredChallenge>();
  const securityEvents: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];

  const matchesSession = (s: StoredSession, where: Record<string, unknown>): boolean => {
    if (where.id && typeof where.id === 'string' && s.id !== where.id) return false;
    if (
      where.id &&
      typeof where.id === 'object' &&
      where.id !== null &&
      'not' in where.id &&
      s.id === (where.id as { not: string }).not
    ) {
      return false;
    }
    if (where.userId && s.userId !== where.userId) return false;
    if (where.familyId && s.familyId !== where.familyId) return false;
    if (where.revokedAt === null && s.revokedAt !== null) return false;
    if (
      where.expiresAt &&
      typeof where.expiresAt === 'object' &&
      where.expiresAt !== null &&
      'gt' in where.expiresAt &&
      s.expiresAt <= (where.expiresAt as { gt: Date }).gt
    ) {
      return false;
    }
    return true;
  };

  const prismaMock = {
    ping: jest.fn().mockResolvedValue('up'),
    $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
    user: {
      findFirst: async ({ where }: { where: { OR?: Array<{ email?: string; phone?: string }> } }) => {
        const clauses = where.OR ?? [];
        for (const u of users.values()) {
          for (const clause of clauses) {
            if (clause.email && u.email === clause.email) return u;
            if (clause.phone && u.phone === clause.phone) return u;
          }
        }
        return null;
      },
      findUnique: async ({ where }: { where: { id?: string; email?: string; phone?: string } }) => {
        if (where.id) return users.get(where.id) ?? null;
        for (const u of users.values()) {
          if (where.email && u.email === where.email) return u;
          if (where.phone && u.phone === where.phone) return u;
        }
        return null;
      },
      create: async ({ data }: { data: Partial<StoredUser> & { fullName: string; passwordHash: string } }) => {
        const now = new Date();
        const user: StoredUser = {
          id: randomUUID(),
          fullName: data.fullName,
          email: data.email ?? null,
          phone: data.phone ?? null,
          passwordHash: data.passwordHash,
          accountType: data.accountType ?? UserAccountType.CUSTOMER,
          status: data.status ?? UserStatus.PENDING_VERIFICATION,
          locale: data.locale ?? 'en',
          emailVerifiedAt: data.emailVerifiedAt ?? null,
          phoneVerifiedAt: data.phoneVerifiedAt ?? null,
          mfaEnabled: data.mfaEnabled ?? false,
          mfaSecretEncrypted: data.mfaSecretEncrypted ?? null,
          mfaBackupCodesHash: data.mfaBackupCodesHash ?? null,
          failedLoginAttempts: data.failedLoginAttempts ?? 0,
          lockedUntil: data.lockedUntil ?? null,
          lastLoginAt: data.lastLoginAt ?? null,
          createdAt: now,
          updatedAt: now,
        };
        users.set(user.id, user);
        return user;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = users.get(where.id);
        if (!existing) throw new Error('User not found');
        const next: StoredUser = { ...existing, ...data, updatedAt: new Date() };
        users.set(existing.id, next);
        return next;
      },
    },
    session: {
      create: async ({ data }: { data: Omit<StoredSession, 'id' | 'createdAt' | 'updatedAt' | 'previousTokenHash' | 'revokedAt' | 'revokeReason'> }) => {
        const now = new Date();
        const session: StoredSession = {
          id: randomUUID(),
          previousTokenHash: null,
          revokedAt: null,
          revokeReason: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        sessions.set(session.id, session);
        return session;
      },
      findUnique: async ({
        where,
        include,
      }: {
        where: { id?: string; refreshTokenHash?: string };
        include?: { user?: boolean };
      }) => {
        let found: StoredSession | undefined;
        if (where.id) {
          found = sessions.get(where.id);
        } else if (where.refreshTokenHash) {
          for (const s of sessions.values()) {
            if (s.refreshTokenHash === where.refreshTokenHash) {
              found = s;
              break;
            }
          }
        }
        if (!found) return null;
        return include?.user ? { ...found, user: users.get(found.userId) ?? null } : found;
      },
      findFirst: async ({ where }: { where: { previousTokenHash?: string } }) => {
        for (const s of sessions.values()) {
          if (where.previousTokenHash && s.previousTokenHash === where.previousTokenHash) {
            return s;
          }
        }
        return null;
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        return Array.from(sessions.values())
          .filter((s) => matchesSession(s, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = sessions.get(where.id);
        if (!existing) throw new Error('Session not found');
        const next: StoredSession = { ...existing, ...data, updatedAt: new Date() };
        sessions.set(existing.id, next);
        return next;
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        let count = 0;
        for (const s of sessions.values()) {
          if (matchesSession(s, where)) {
            sessions.set(s.id, { ...s, ...data, updatedAt: new Date() });
            count += 1;
          }
        }
        return { count };
      },
    },
    verificationChallenge: {
      create: async ({ data }: { data: Omit<StoredChallenge, 'id' | 'attempts' | 'maxAttempts' | 'consumedAt' | 'createdAt'> }) => {
        const challenge: StoredChallenge = {
          id: randomUUID(),
          attempts: 0,
          maxAttempts: 5,
          consumedAt: null,
          createdAt: new Date(),
          ...data,
        };
        challenges.set(challenge.id, challenge);
        return challenge;
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const matching = Array.from(challenges.values())
          .filter((c) => {
            if (where.userId && c.userId !== where.userId) return false;
            if (where.target && c.target !== where.target) return false;
            if (where.channel && c.channel !== where.channel) return false;
            if (where.purpose && c.purpose !== where.purpose) return false;
            if (where.consumedAt === null && c.consumedAt !== null) return false;
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return matching[0] ?? null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = challenges.get(where.id);
        if (!existing) throw new Error('Challenge not found');
        const nextAttempts =
          data.attempts &&
          typeof data.attempts === 'object' &&
          'increment' in data.attempts
            ? existing.attempts + Number((data.attempts as { increment: number }).increment)
            : (data.attempts as number | undefined) ?? existing.attempts;
        const next: StoredChallenge = {
          ...existing,
          ...data,
          attempts: nextAttempts,
        };
        challenges.set(existing.id, next);
        return next;
      },
    },
    securityEvent: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        securityEvents.push(data);
        return data;
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        auditLogs.push(data);
        return data;
      },
    },
    featureFlag: {
      findMany: async () => [],
      count: async () => 0,
    },
    _stores: { users, sessions, challenges, securityEvents, auditLogs },
  };

  return prismaMock;
}

describe('Phase 4 Authentication, Session Security & Portal Isolation (Supertest)', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createInMemoryPrisma>;

  beforeEach(async () => {
    prismaMock = createInMemoryPrisma();
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long';
    process.env.MFA_ENCRYPTION_KEY = 'test_mfa_encrypt_key_at_least_32_chars_long';
    process.env.AUTH_DEBUG_OTP = 'true';

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
        PrismaModule,
        RedisModule,
        PlatformModule,
        AuthModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue({ ping: jest.fn().mockResolvedValue('up') })
      .compile();

    app = moduleRef.createNestApplication();
    const correlationMiddleware = new CorrelationIdMiddleware();
    app.use(correlationMiddleware.use.bind(correlationMiddleware));
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects public admin registration and extra privilege fields', async () => {
    const adminAttempt = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Rogue User',
        email: 'rogue@example.so',
        password: 'Password123',
        accountType: 'ADMIN',
      })
      .expect(400);
    expect(adminAttempt.body.code).toBe('BAD_REQUEST');

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Rogue User',
        email: 'rogue2@example.so',
        password: 'Password123',
        isAdmin: true,
      })
      .expect(400);
  });

  it('registers customer/seller, verifies OTP, enforces lockout, and prevents session IDOR', async () => {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Hodan Warsame',
        phone: '0615001122',
        email: 'hodan@dukaamo.so',
        password: 'Password123',
        accountType: 'SELLER',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    expect(reg.body.user.accountType).toBe('SELLER');
    expect(reg.body.user.phone).toBe('+252615001122');
    expect(reg.body.user.status).toBe('PENDING_VERIFICATION');
    expect(reg.body.user.passwordHash).toBeUndefined();
    expect(reg.body.devOtpPreview).toMatch(/^\d{6}$/);

    // Verify OTP activates account
    const verified = await request(app.getHttpServer())
      .post('/api/v1/auth/verification/verify')
      .send({
        channel: 'PHONE',
        target: '+252615001122',
        code: reg.body.devOtpPreview,
      })
      .expect(200);
    expect(verified.body.verified).toBe(true);
    expect(verified.body.user.status).toBe('ACTIVE');
    expect(verified.body.user.phoneVerified).toBe(true);

    // Register a second customer and test cross-user session IDOR protection
    const userB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Amina Ali',
        email: 'amina@dukaamo.so',
        password: 'Password123',
      })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/v1/auth/sessions/${userB.body.sessionId}`)
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .expect(404);

    // Brute-force lockout after 5 wrong password attempts
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: 'amina@dukaamo.so', password: 'WrongPassword1' })
        .expect(401);
    }
    const locked = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'amina@dukaamo.so', password: 'Password123' })
      .expect(429);
    expect(locked.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('rotates refresh tokens and revokes entire session family on token reuse', async () => {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Abdi Hassan',
        email: 'abdi@dukaamo.so',
        password: 'Password123',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    const refreshed = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken })
      .expect(200);
    expect(refreshed.body.refreshToken).not.toBe(reg.body.refreshToken);

    // Replay already-rotated refreshToken -> must trigger reuse detection and revoke family
    const reuse = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: reg.body.refreshToken })
      .expect(401);
    expect(reuse.body.code).toBe('TOKEN_REUSE_DETECTED');

    // Newer token in the same family must now also fail
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(401);

    // Access token tied to revoked session must be denied
    const meAfterRevoke = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${refreshed.body.accessToken}`)
      .expect(401);
    expect(meAfterRevoke.body.code).toBe('SESSION_REVOKED');
  });

  it('isolates Super Admin login, enforces mandatory MFA, and rejects customer login on admin portal', async () => {
    const adminPasswordHash = await hashPassword('AdminStrong123');
    const adminUser = await prismaMock.user.create({
      data: {
        fullName: 'Platform Admin',
        email: 'admin@dukaamo.so',
        passwordHash: adminPasswordHash,
        accountType: UserAccountType.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });

    // Customer cannot access admin portal
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Customer One',
        email: 'cust@dukaamo.so',
        password: 'Password123',
      })
      .expect(201);

    const customerOnAdmin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ identifier: 'cust@dukaamo.so', password: 'Password123' })
      .expect(403);
    expect(customerOnAdmin.body.code).toBe('ADMIN_PORTAL_ONLY');

    // Admin cannot sign in on marketplace endpoint
    const adminOnMarketplace = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@dukaamo.so', password: 'AdminStrong123' })
      .expect(403);
    expect(adminOnMarketplace.body.code).toBe('ADMIN_PORTAL_REQUIRED');

    // Admin isolated login forces MFA challenge
    const step1 = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ identifier: 'admin@dukaamo.so', password: 'AdminStrong123' })
      .expect(200);
    expect(step1.body.mfaRequired).toBe(true);
    expect(step1.body.mfaSetupRequired).toBe(true);
    expect(step1.body.accessToken).toBeUndefined();
    expect(step1.body.manualSecret).toBeTruthy();

    const code = generateTotpCode(step1.body.manualSecret as string);
    const step2 = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/mfa/verify')
      .send({ challengeToken: step1.body.challengeToken, code })
      .expect(200);
    expect(step2.body.user.id).toBe(adminUser.id);
    expect(step2.body.user.mfaEnabled).toBe(true);
    expect(step2.body.accessToken).toBeTruthy();

    // Admin cannot disable MFA
    const nextCode = generateTotpCode(step1.body.manualSecret as string);
    const disableRes = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/disable')
      .set('Authorization', `Bearer ${step2.body.accessToken}`)
      .send({ code: nextCode })
      .expect(403);
    expect(disableRes.body.code).toBe('MFA_REQUIRED_FOR_ADMIN');
  });

  it('enforces CSRF protection for cookie-authenticated mutations and supports password reset', async () => {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Web User',
        email: 'webuser@dukaamo.so',
        password: 'Password123',
        clientApp: 'marketplace-web',
      })
      .expect(201);

    const setCookies = reg.headers['set-cookie'] as unknown as string[];
    expect(setCookies.some((c) => c.startsWith('dukaamo_access_token='))).toBe(true);
    expect(setCookies.some((c) => c.includes('HttpOnly'))).toBe(true);

    const csrfCookie = setCookies
      .find((c) => c.startsWith('dukaamo_csrf='))
      ?.split(';')[0]
      ?.split('=')[1];
    expect(csrfCookie).toBeTruthy();

    const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');

    // Cookie mutation without X-CSRF-Token must fail with 403
    const noCsrf = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/setup')
      .set('Cookie', cookieHeader)
      .expect(403);
    expect(noCsrf.body.code).toBe('CSRF_VALIDATION_FAILED');

    // Cookie mutation with matching X-CSRF-Token succeeds
    const withCsrf = await request(app.getHttpServer())
      .post('/api/v1/auth/mfa/setup')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!)
      .expect(201);
    expect(withCsrf.body.secret).toBeTruthy();

    // Forgot + reset password revokes existing sessions
    const forgot = await request(app.getHttpServer())
      .post('/api/v1/auth/password/forgot')
      .send({ identifier: 'webuser@dukaamo.so' })
      .expect(200);
    expect(forgot.body.accepted).toBe(true);

    await request(app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .send({
        identifier: 'webuser@dukaamo.so',
        code: forgot.body.devOtpPreview,
        newPassword: 'NewPassword456',
      })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'webuser@dukaamo.so', password: 'NewPassword456' })
      .expect(200);
  });
});
