import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthPortal, UserStatus } from '@prisma/client';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { ACCESS_COOKIE_NAME, CSRF_COOKIE_NAME } from './auth-cookies.util';
import { safeEqualHex } from './crypto.util';

export const PORTAL_SCOPE_KEY = 'portal_scope';
export const PortalScope = (portal: 'marketplace' | 'admin') => SetMetadata(PORTAL_SCOPE_KEY, portal);

export type AccessTokenPayload = {
  sub: string;
  sid: string;
  portal: 'marketplace' | 'admin';
  accountType: 'CUSTOMER' | 'SELLER' | 'ADMIN';
  typ: 'access';
};

export type AuthenticatedRequest = Request & {
  authUser?: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    accountType: 'CUSTOMER' | 'SELLER' | 'ADMIN';
    status: UserStatus;
    locale: 'en' | 'so';
    mfaEnabled: boolean;
    emailVerified: boolean;
    phoneVerified: boolean;
    createdAt: string;
  };
  authSessionId?: string;
  authPortal?: 'marketplace' | 'admin';
};

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SESSION_CACHE_TTL_MS = 30_000;

type CachedSessionEntry = {
  expiresAt: number;
  portal: AuthPortal;
  userStatus: UserStatus;
  sessionExpiresAtMs: number;
  authUser: NonNullable<AuthenticatedRequest['authUser']>;
};

const sessionCache = new Map<string, CachedSessionEntry>();

export function invalidateSessionCache(sessionId?: string): void {
  if (sessionId) {
    sessionCache.delete(sessionId);
    return;
  }
  sessionCache.clear();
}

export function invalidateUserSessionCache(userId: string): void {
  for (const [sid, entry] of sessionCache.entries()) {
    if (entry.authUser.id === userId) {
      sessionCache.delete(sid);
    }
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = req.header('authorization');
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;

    let token: string | undefined;
    let authenticatedViaCookie = false;

    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (cookies[ACCESS_COOKIE_NAME]) {
      token = cookies[ACCESS_COOKIE_NAME];
      authenticatedViaCookie = true;
    }

    if (!token) {
      throw new UnauthorizedException({
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Valid authentication credentials are required',
      });
    }

    if (authenticatedViaCookie && MUTATING_METHODS.has(req.method.toUpperCase())) {
      const csrfCookie = cookies[CSRF_COOKIE_NAME];
      const csrfHeader = req.header('x-csrf-token');
      if (!csrfCookie || !csrfHeader || !safeEqualHex(csrfCookie, csrfHeader)) {
        throw new ForbiddenException({
          code: 'CSRF_VALIDATION_FAILED',
          message: 'Missing or invalid CSRF token for cookie-authenticated request',
        });
      }
    }

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        message: 'Access token is invalid or expired',
      });
    }

    if (payload.typ !== 'access' || !payload.sub || !payload.sid) {
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        message: 'Access token payload is invalid',
      });
    }

    const now = Date.now();
    let cached = sessionCache.get(payload.sid);
    if (cached && (cached.expiresAt <= now || cached.sessionExpiresAtMs <= now)) {
      sessionCache.delete(payload.sid);
      cached = undefined;
    }

    if (!cached) {
      const session = await this.prisma.session.findUnique({
        where: { id: payload.sid },
        include: { user: true },
      });

      if (
        !session ||
        session.userId !== payload.sub ||
        session.revokedAt !== null ||
        session.expiresAt.getTime() <= now
      ) {
        sessionCache.delete(payload.sid);
        throw new UnauthorizedException({
          code: 'SESSION_REVOKED',
          message: 'Session has expired or been revoked',
        });
      }

      cached = {
        expiresAt: now + SESSION_CACHE_TTL_MS,
        portal: session.portal,
        userStatus: session.user.status,
        sessionExpiresAtMs: session.expiresAt.getTime(),
        authUser: {
          id: session.user.id,
          fullName: session.user.fullName,
          email: session.user.email,
          phone: session.user.phone,
          accountType: session.user.accountType,
          status: session.user.status,
          locale: session.user.locale === 'so' ? 'so' : 'en',
          mfaEnabled: session.user.mfaEnabled,
          emailVerified: session.user.emailVerifiedAt !== null,
          phoneVerified: session.user.phoneVerifiedAt !== null,
          createdAt: session.user.createdAt.toISOString(),
        },
      };
      sessionCache.set(payload.sid, cached);
    }

    if (
      cached.userStatus === UserStatus.SUSPENDED ||
      cached.userStatus === UserStatus.DEACTIVATED
    ) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Account is suspended or deactivated',
      });
    }

    const requiredPortal = this.reflector.getAllAndOverride<'marketplace' | 'admin' | undefined>(
      PORTAL_SCOPE_KEY,
      [context.getHandler(), context.getClass()],
    );

    const expectedPrismaPortal =
      requiredPortal === 'admin'
        ? AuthPortal.ADMIN
        : requiredPortal === 'marketplace'
          ? AuthPortal.MARKETPLACE
          : undefined;

    if (expectedPrismaPortal && cached.portal !== expectedPrismaPortal) {
      throw new ForbiddenException({
        code: 'PORTAL_ACCESS_DENIED',
        message: 'Session does not belong to the required portal',
      });
    }

    req.authSessionId = payload.sid;
    req.authPortal = cached.portal === AuthPortal.ADMIN ? 'admin' : 'marketplace';
    req.authUser = cached.authUser;

    return true;
  }
}
