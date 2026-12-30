import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthPortal, UserAccountType, UserStatus } from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { CorrelationIdMiddleware } from '../common/correlation-id.middleware';
import { AllExceptionsFilter } from '../common/http-exception.filter';
import { configureApp } from '../main';
import { PlatformModule } from '../platform/platform.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { RbacModule } from '../rbac/rbac.module';
import { RedisModule } from '../redis/redis.module';
import { RedisService } from '../redis/redis.service';
import { ProfileModule } from './profile.module';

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

type StoredPreference = {
  userId: string;
  preferredLocale: string;
  preferredCurrency: string;
  preferredRegion: string | null;
  preferredCity: string | null;
  emailOrderUpdates: boolean;
  smsOrderUpdates: boolean;
  marketingOptIn: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type StoredAddress = {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  countryCode: string;
  region: string;
  city: string;
  district: string | null;
  streetAddress: string;
  landmark: string | null;
  postalCode: string | null;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
};

function createProfilePrismaMock() {
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, StoredSession>();
  const preferences = new Map<string, StoredPreference>();
  const addresses = new Map<string, StoredAddress>();
  const auditLogs: Array<Record<string, unknown>> = [];

  const txClient = {
    user: {
      findFirst: async ({ where }: { where: { OR?: Array<{ email?: string; phone?: string }> } }) => {
        for (const u of users.values()) {
          for (const clause of where.OR ?? []) {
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
          mfaEnabled: false,
          mfaSecretEncrypted: null,
          mfaBackupCodesHash: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: null,
          createdAt: now,
          updatedAt: now,
        };
        users.set(user.id, user);
        return user;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = users.get(where.id)!;
        const next = { ...existing, ...data, updatedAt: new Date() };
        users.set(existing.id, next);
        return next;
      },
    },
    session: {
      create: async ({ data }: { data: Omit<StoredSession, 'id' | 'createdAt' | 'updatedAt' | 'previousTokenHash' | 'revokedAt' | 'revokeReason'> }) => {
        const session: StoredSession = {
          id: randomUUID(),
          previousTokenHash: null,
          revokedAt: null,
          revokeReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        sessions.set(session.id, session);
        return session;
      },
      findUnique: async ({ where, include }: { where: { id?: string }; include?: { user?: boolean } }) => {
        const s = where.id ? sessions.get(where.id) : undefined;
        if (!s) return null;
        return include?.user ? { ...s, user: users.get(s.userId) ?? null } : s;
      },
    },
    userPreference: {
      findUnique: async ({ where }: { where: { userId: string } }) => preferences.get(where.userId) ?? null,
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: { userId: string };
        update: Record<string, unknown>;
        create: Omit<StoredPreference, 'createdAt' | 'updatedAt'>;
      }) => {
        const existing = preferences.get(where.userId);
        const now = new Date();
        if (existing) {
          const next = { ...existing, ...update, updatedAt: now };
          preferences.set(where.userId, next);
          return next;
        }
        const created: StoredPreference = { ...create, createdAt: now, updatedAt: now };
        preferences.set(where.userId, created);
        return created;
      },
    },
    address: {
      count: async ({ where }: { where: { userId: string } }) =>
        Array.from(addresses.values()).filter((a) => a.userId === where.userId).length,
      findMany: async ({ where }: { where: { userId: string } }) =>
        Array.from(addresses.values())
          .filter((a) => a.userId === where.userId)
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAt.getTime() - a.createdAt.getTime()),
      findFirst: async ({ where }: { where: { id?: string; userId: string } }) => {
        const matching = Array.from(addresses.values())
          .filter((a) => (!where.id || a.id === where.id) && a.userId === where.userId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return matching[0] ?? null;
      },
      create: async ({ data }: { data: Omit<StoredAddress, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const row: StoredAddress = {
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        addresses.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = addresses.get(where.id)!;
        const next = { ...existing, ...data, updatedAt: new Date() };
        addresses.set(existing.id, next);
        return next;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { userId: string; isDefault?: boolean; id?: { not: string } };
        data: Record<string, unknown>;
      }) => {
        let count = 0;
        for (const row of addresses.values()) {
          if (row.userId !== where.userId) continue;
          if (where.isDefault !== undefined && row.isDefault !== where.isDefault) continue;
          if (where.id?.not && row.id === where.id.not) continue;
          addresses.set(row.id, { ...row, ...data, updatedAt: new Date() });
          count += 1;
        }
        return { count };
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const existing = addresses.get(where.id)!;
        addresses.delete(where.id);
        return existing;
      },
    },
    role: { findUnique: async () => null },
    userRole: { findMany: async () => [] },
    verificationChallenge: { create: async () => ({ id: randomUUID() }) },
    securityEvent: { create: async () => ({}) },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        auditLogs.push(data);
        return data;
      },
    },
  };

  return {
    ...txClient,
    ping: jest.fn().mockResolvedValue('up'),
    $transaction: async <T>(
      input: Array<Promise<T>> | ((tx: typeof txClient) => Promise<T>),
    ): Promise<T[] | T> => {
      if (typeof input === 'function') {
        return input(txClient);
      }
      return Promise.all(input);
    },
  };
}

describe('Phase 6 Profiles, Addresses & Localization (Supertest)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const prismaMock = createProfilePrismaMock();
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long';
    process.env.MFA_ENCRYPTION_KEY = 'test_mfa_encrypt_key_at_least_32_chars_long';

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
        PrismaModule,
        RedisModule,
        PlatformModule,
        RbacModule,
        AuthModule,
        ProfileModule,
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

  it('serves Somalia localization catalog and persists bilingual SO/EN profile preferences', async () => {
    const catalog = await request(app.getHttpServer())
      .get('/api/v1/profile/localization')
      .expect(200);
    expect(catalog.body.locales).toEqual(['en', 'so']);
    expect(catalog.body.defaultCurrency).toBe('USD');
    expect(catalog.body.regions.some((r: { nameEn: string }) => r.nameEn === 'Banadir')).toBe(true);

    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Farah Ahmed',
        email: 'farah@dukaamo.so',
        password: 'Password123',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    const updated = await request(app.getHttpServer())
      .patch('/api/v1/profile')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({
        fullName: 'Farah Ahmed Noor',
        locale: 'so',
        preferredRegion: 'Banadir',
        preferredCity: 'Mogadishu',
        marketingOptIn: true,
      })
      .expect(200);

    expect(updated.body.user.fullName).toBe('Farah Ahmed Noor');
    expect(updated.body.user.locale).toBe('so');
    expect(updated.body.preferences.preferredLocale).toBe('so');
    expect(updated.body.preferences.preferredCity).toBe('Mogadishu');
    expect(updated.body.preferences.marketingOptIn).toBe(true);

    // ValidationPipe rejects extra unexpected fields on profile update
    await request(app.getHttpServer())
      .patch('/api/v1/profile')
      .set('Authorization', `Bearer ${reg.body.accessToken}`)
      .send({ accountType: 'ADMIN' })
      .expect(400);
  });

  it('manages Somalia addresses with atomic default promotion and blocks cross-user IDOR', async () => {
    const userA = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'User A',
        email: 'usera@dukaamo.so',
        password: 'Password123',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    const userB = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'User B',
        email: 'userb@dukaamo.so',
        password: 'Password123',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    // First address auto-becomes default + normalizes Somalia phone
    const addr1 = await request(app.getHttpServer())
      .post('/api/v1/profile/addresses')
      .set('Authorization', `Bearer ${userA.body.accessToken}`)
      .send({
        label: 'Home',
        recipientName: 'User A',
        phone: '0615001122',
        region: 'Banadir',
        city: 'Mogadishu',
        district: 'Hodan',
        streetAddress: 'Maka Al Mukarama Rd',
        landmark: 'Near KM4 Junction',
      })
      .expect(201);
    expect(addr1.body.isDefault).toBe(true);
    expect(addr1.body.phone).toBe('+252615001122');

    // Second default address unsets first default
    const addr2 = await request(app.getHttpServer())
      .post('/api/v1/profile/addresses')
      .set('Authorization', `Bearer ${userA.body.accessToken}`)
      .send({
        label: 'Warehouse',
        recipientName: 'User A Logistics',
        phone: '+252634001122',
        region: 'Woqooyi Galbeed',
        city: 'Hargeisa',
        streetAddress: 'Independence Ave',
        isDefault: true,
      })
      .expect(201);
    expect(addr2.body.isDefault).toBe(true);

    const listA = await request(app.getHttpServer())
      .get('/api/v1/profile/addresses')
      .set('Authorization', `Bearer ${userA.body.accessToken}`)
      .expect(200);
    expect(listA.body).toHaveLength(2);
    expect(listA.body.find((a: { id: string }) => a.id === addr1.body.id).isDefault).toBe(false);

    // User B cannot read, patch, set default, or delete User A's address (IDOR prevention)
    await request(app.getHttpServer())
      .patch(`/api/v1/profile/addresses/${addr2.body.id}`)
      .set('Authorization', `Bearer ${userB.body.accessToken}`)
      .send({ label: 'Hacked' })
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/profile/addresses/${addr2.body.id}/default`)
      .set('Authorization', `Bearer ${userB.body.accessToken}`)
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/profile/addresses/${addr2.body.id}`)
      .set('Authorization', `Bearer ${userB.body.accessToken}`)
      .expect(404);

    // Deleting default address re-promotes remaining address
    await request(app.getHttpServer())
      .delete(`/api/v1/profile/addresses/${addr2.body.id}`)
      .set('Authorization', `Bearer ${userA.body.accessToken}`)
      .expect(200);

    const remaining = await request(app.getHttpServer())
      .get('/api/v1/profile/addresses')
      .set('Authorization', `Bearer ${userA.body.accessToken}`)
      .expect(200);
    expect(remaining.body).toHaveLength(1);
    expect(remaining.body[0].isDefault).toBe(true);
  });
});
