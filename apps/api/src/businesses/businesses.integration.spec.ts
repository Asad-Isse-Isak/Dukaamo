import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  AuthPortal,
  BusinessType,
  RoleScope,
  UserAccountType,
  UserStatus,
  VerificationStatus,
} from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { generateTotpCode, hashPassword } from '../auth/crypto.util';
import { CorrelationIdMiddleware } from '../common/correlation-id.middleware';
import { AllExceptionsFilter } from '../common/http-exception.filter';
import { configureApp } from '../main';
import { PlatformModule } from '../platform/platform.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from '../rbac/rbac.constants';
import { RbacModule } from '../rbac/rbac.module';
import { RedisModule } from '../redis/redis.module';
import { RedisService } from '../redis/redis.service';
import { BusinessesModule } from './businesses.module';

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

type StoredBusiness = {
  id: string;
  ownerUserId: string;
  legalName: string;
  displayName: string;
  slug: string;
  businessType: BusinessType;
  verificationStatus: VerificationStatus;
  contactPhone: string;
  contactEmail: string | null;
  region: string;
  city: string;
  isPubliclyActive: boolean;
  approvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredShopProfile = {
  id: string;
  businessId: string;
  displayName: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  logoAssetKey: string | null;
  bannerAssetKey: string | null;
  region: string;
  city: string;
  district: string | null;
  addressLine: string;
  operatingHours: Record<string, unknown>;
  returnPolicy: string | null;
  shippingPolicy: string | null;
  supportsRetail: boolean;
  supportsWholesale: boolean;
  isPublished: boolean;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredRestaurantProfile = {
  id: string;
  businessId: string;
  displayName: string;
  slug: string;
  cuisineType: string;
  description: string | null;
  logoAssetKey: string | null;
  bannerAssetKey: string | null;
  region: string;
  city: string;
  district: string | null;
  addressLine: string;
  operatingHours: Record<string, unknown>;
  minOrderUsd: number;
  prepTimeMinutes: number;
  deliveryFeeNote: string | null;
  isAcceptingOrders: boolean;
  dineInAvailable: boolean;
  takeawayAvailable: boolean;
  deliveryAvailable: boolean;
  isPublished: boolean;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

function createBusinessesPrismaMock() {
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, StoredSession>();
  const roles = new Map<string, { id: string; code: string; name: string; scope: RoleScope; isSystem: boolean }>();
  const permissions = new Map<string, { id: string; code: string; resource: string; action: string }>();
  const rolePermissions: Array<{ roleId: string; permissionId: string }> = [];
  const userRoles: Array<{ id: string; userId: string; roleId: string; businessId: string | null; assignedBy: string | null }> = [];
  const businesses = new Map<string, StoredBusiness>();
  const shops = new Map<string, StoredShopProfile>();
  const restaurants = new Map<string, StoredRestaurantProfile>();
  const auditLogs: Array<Record<string, unknown>> = [];
  const securityEvents: Array<Record<string, unknown>> = [];

  for (const p of SYSTEM_PERMISSIONS) {
    const id = randomUUID();
    permissions.set(id, { id, code: p.code, resource: p.resource, action: p.action });
  }
  const permByCode = new Map(Array.from(permissions.values()).map((p) => [p.code, p]));
  for (const r of SYSTEM_ROLES) {
    const id = randomUUID();
    roles.set(id, { id, code: r.code, name: r.name, scope: r.scope as RoleScope, isSystem: true });
    for (const code of r.permissions) {
      const perm = permByCode.get(code);
      if (perm) rolePermissions.push({ roleId: id, permissionId: perm.id });
    }
  }

  const hydrateRole = (roleId: string) => {
    const r = roles.get(roleId)!;
    return {
      ...r,
      rolePermissions: rolePermissions
        .filter((rp) => rp.roleId === roleId)
        .map((rp) => ({ ...rp, permission: permissions.get(rp.permissionId)! })),
    };
  };

  const hydrateBusiness = (biz: StoredBusiness) => ({
    ...biz,
    shopProfile: Array.from(shops.values()).find((s) => s.businessId === biz.id) ?? null,
    restaurantProfile:
      Array.from(restaurants.values()).find((r) => r.businessId === biz.id) ?? null,
  });

  const filterShops = (where?: Record<string, unknown>) =>
    Array.from(shops.values()).filter((s) => {
      const biz = businesses.get(s.businessId)!;
      if (where?.isPublished !== undefined && s.isPublished !== where.isPublished) return false;
      const bizWhere = where?.business as
        | { verificationStatus?: VerificationStatus; isPubliclyActive?: boolean }
        | undefined;
      if (bizWhere?.verificationStatus && biz.verificationStatus !== bizWhere.verificationStatus) {
        return false;
      }
      if (
        bizWhere?.isPubliclyActive !== undefined &&
        biz.isPubliclyActive !== bizWhere.isPubliclyActive
      ) {
        return false;
      }
      if (where?.city && s.city !== where.city) return false;
      if (where?.region && s.region !== where.region) return false;
      if (
        where?.supportsWholesale !== undefined &&
        s.supportsWholesale !== where.supportsWholesale
      ) {
        return false;
      }
      return true;
    });

  const filterRestaurants = (where?: Record<string, unknown>) =>
    Array.from(restaurants.values()).filter((r) => {
      const biz = businesses.get(r.businessId)!;
      if (where?.isPublished !== undefined && r.isPublished !== where.isPublished) return false;
      const bizWhere = where?.business as
        | { verificationStatus?: VerificationStatus; isPubliclyActive?: boolean }
        | undefined;
      if (bizWhere?.verificationStatus && biz.verificationStatus !== bizWhere.verificationStatus) {
        return false;
      }
      if (
        bizWhere?.isPubliclyActive !== undefined &&
        biz.isPubliclyActive !== bizWhere.isPubliclyActive
      ) {
        return false;
      }
      if (where?.city && r.city !== where.city) return false;
      if (where?.region && r.region !== where.region) return false;
      return true;
    });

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
          status: data.status ?? UserStatus.ACTIVE,
          locale: data.locale ?? 'en',
          emailVerifiedAt: data.emailVerifiedAt ?? null,
          phoneVerifiedAt: data.phoneVerifiedAt ?? null,
          mfaEnabled: data.mfaEnabled ?? false,
          mfaSecretEncrypted: data.mfaSecretEncrypted ?? null,
          mfaBackupCodesHash: data.mfaBackupCodesHash ?? null,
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
    role: {
      findUnique: async ({ where }: { where: { code?: string } }) =>
        Array.from(roles.values()).find((r) => r.code === where.code) ?? null,
    },
    userRole: {
      findFirst: async ({ where }: { where: { userId: string; roleId: string; businessId: string | null } }) =>
        userRoles.find(
          (ur) => ur.userId === where.userId && ur.roleId === where.roleId && ur.businessId === where.businessId,
        ) ?? null,
      findMany: async ({ where }: { where: { userId: string } }) =>
        userRoles
          .filter((ur) => ur.userId === where.userId)
          .map((ur) => ({ ...ur, role: hydrateRole(ur.roleId) })),
      create: async ({ data }: { data: { userId: string; roleId: string; businessId: string | null; assignedBy: string | null } }) => {
        const row = { id: randomUUID(), ...data };
        userRoles.push(row);
        return row;
      },
    },
    business: {
      create: async ({ data }: { data: Omit<StoredBusiness, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const biz: StoredBusiness = {
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        businesses.set(biz.id, biz);
        return biz;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const biz = businesses.get(where.id);
        return biz ? hydrateBusiness(biz) : null;
      },
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const biz = businesses.get(where.id);
        if (!biz) throw new Error('Not found');
        return hydrateBusiness(biz);
      },
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        Array.from(businesses.values())
          .filter((b) => {
            if (!where) return true;
            if (Array.isArray(where.OR)) {
              return where.OR.some((clause: { ownerUserId?: string; id?: { in: string[] } }) => {
                if (clause.ownerUserId && b.ownerUserId === clause.ownerUserId) return true;
                if (clause.id?.in && clause.id.in.includes(b.id)) return true;
                return false;
              });
            }
            if (where.ownerUserId && b.ownerUserId !== where.ownerUserId) return false;
            if (
              where.verificationStatus &&
              b.verificationStatus !== where.verificationStatus
            ) {
              return false;
            }
            if (
              where.isPubliclyActive !== undefined &&
              b.isPubliclyActive !== where.isPubliclyActive
            ) {
              return false;
            }
            return true;
          })
          .map(hydrateBusiness),
      count: async ({ where }: { where?: Record<string, unknown> }) =>
        Array.from(businesses.values()).filter((b) => {
          if (where?.verificationStatus && b.verificationStatus !== where.verificationStatus) {
            return false;
          }
          if (
            where?.isPubliclyActive !== undefined &&
            b.isPubliclyActive !== where.isPubliclyActive
          ) {
            return false;
          }
          return true;
        }).length,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = businesses.get(where.id)!;
        const next = { ...existing, ...data, updatedAt: new Date() };
        businesses.set(existing.id, next);
        return next;
      },
    },
    shopProfile: {
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        filterShops(where).map((s) => ({ ...s, business: businesses.get(s.businessId)! })),
      count: async ({ where }: { where?: Record<string, unknown> }) =>
        filterShops(where).length,
      findUnique: async ({ where, include }: { where: { slug?: string; businessId?: string }; include?: { business?: boolean } }) => {
        const found = Array.from(shops.values()).find((s) => {
          if (where.slug && s.slug === where.slug) return true;
          if (where.businessId && s.businessId === where.businessId) return true;
          return false;
        });
        if (!found) return null;
        return include?.business ? { ...found, business: businesses.get(found.businessId)! } : found;
      },
      create: async ({ data }: { data: Omit<StoredShopProfile, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const row: StoredShopProfile = {
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        shops.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: { where: { businessId: string }; data: Record<string, unknown> }) => {
        const existing = Array.from(shops.values()).find((s) => s.businessId === where.businessId)!;
        const cleanData = Object.fromEntries(
          Object.entries(data).filter(([, v]) => v !== undefined),
        );
        const next = { ...existing, ...cleanData, updatedAt: new Date() };
        shops.set(existing.id, next);
        return next;
      },
    },
    restaurantProfile: {
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        filterRestaurants(where).map((r) => ({ ...r, business: businesses.get(r.businessId)! })),
      count: async ({ where }: { where?: Record<string, unknown> }) =>
        filterRestaurants(where).length,
      findUnique: async ({ where, include }: { where: { slug?: string; businessId?: string }; include?: { business?: boolean } }) => {
        const found = Array.from(restaurants.values()).find((r) => {
          if (where.slug && r.slug === where.slug) return true;
          if (where.businessId && r.businessId === where.businessId) return true;
          return false;
        });
        if (!found) return null;
        return include?.business ? { ...found, business: businesses.get(found.businessId)! } : found;
      },
      create: async ({ data }: { data: Omit<StoredRestaurantProfile, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const row: StoredRestaurantProfile = {
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        restaurants.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: { where: { businessId: string }; data: Record<string, unknown> }) => {
        const existing = Array.from(restaurants.values()).find((r) => r.businessId === where.businessId)!;
        const cleanData = Object.fromEntries(
          Object.entries(data).filter(([, v]) => v !== undefined),
        );
        const next = { ...existing, ...cleanData, updatedAt: new Date() };
        restaurants.set(existing.id, next);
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
    _stores: { auditLogs, businesses, shops, restaurants },
  };
}

describe('Phase 8 Shop & Restaurant Business Management + Public Eligibility (Supertest)', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createBusinessesPrismaMock>;

  beforeEach(async () => {
    prismaMock = createBusinessesPrismaMock();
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
        BusinessesModule,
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

  async function loginAsAdmin(email: string, roleCode: string) {
    const hash = await hashPassword('AdminStrong123');
    const user = await prismaMock.user.create({
      data: {
        fullName: `${roleCode} Admin`,
        email,
        passwordHash: hash,
        accountType: UserAccountType.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    const role = await prismaMock.role.findUnique({ where: { code: roleCode } });
    await prismaMock.userRole.create({
      data: { userId: user.id, roleId: role!.id, businessId: null, assignedBy: user.id },
    });

    const step1 = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ identifier: email, password: 'AdminStrong123' })
      .expect(200);
    const code = generateTotpCode(step1.body.manualSecret as string);
    const step2 = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/mfa/verify')
      .send({ challengeToken: step1.body.challengeToken, code })
      .expect(200);
    return { user, accessToken: step2.body.accessToken as string };
  }

  async function createSellerUser(email: string, name: string) {
    const hash = await hashPassword('Password123');
    const user = await prismaMock.user.create({
      data: {
        fullName: name,
        email,
        passwordHash: hash,
        accountType: UserAccountType.SELLER,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'Password123' })
      .expect(200);
    return { user, accessToken: login.body.accessToken as string };
  }

  async function assignBusinessRole(userId: string, roleCode: string, businessId: string) {
    const role = await prismaMock.role.findUnique({ where: { code: roleCode } });
    await prismaMock.userRole.create({
      data: { userId, roleId: role!.id, businessId, assignedBy: userId },
    });
  }

  it('enforces verification-before-publish, business type guardrails, IDOR, public discovery, and admin hide/unpublish', async () => {
    const opsAdmin = await loginAsAdmin('ops-p8@dukaamo.so', 'OPS_ADMIN');
    const marketingAdmin = await loginAsAdmin('mkt-p8@dukaamo.so', 'MARKETING_ADMIN');

    const sellerWholesale = await createSellerUser('wholesale@banadir.so', 'Banadir Owner');
    const sellerRestaurant = await createSellerUser('chef@hargeisa.so', 'Hargeisa Chef');
    const managerStaff = await createSellerUser('mgr@banadir.so', 'Banadir Manager');

    const bizWholesale = await prismaMock.business.create({
      data: {
        ownerUserId: sellerWholesale.user.id,
        legalName: 'Banadir Wholesale LLC',
        displayName: 'Banadir Wholesale',
        slug: 'banadir-wholesale-01',
        businessType: BusinessType.WHOLESALER,
        verificationStatus: VerificationStatus.SUBMITTED,
        contactPhone: '+252615001111',
        contactEmail: 'trade@banadir.so',
        region: 'Banadir',
        city: 'Mogadishu',
        isPubliclyActive: false,
        approvedAt: null,
      },
    });
    await assignBusinessRole(sellerWholesale.user.id, 'SELLER_OWNER', bizWholesale.id);
    await assignBusinessRole(managerStaff.user.id, 'SELLER_MANAGER', bizWholesale.id);

    const bizRestaurant = await prismaMock.business.create({
      data: {
        ownerUserId: sellerRestaurant.user.id,
        legalName: 'Hargeisa Grill Ltd',
        displayName: 'Hargeisa Grill',
        slug: 'hargeisa-grill-01',
        businessType: BusinessType.RESTAURANT,
        verificationStatus: VerificationStatus.APPROVED,
        contactPhone: '+252635002222',
        contactEmail: 'hello@hargeisagrill.so',
        region: 'Woqooyi Galbeed',
        city: 'Hargeisa',
        isPubliclyActive: true,
        approvedAt: new Date(),
      },
    });
    await assignBusinessRole(sellerRestaurant.user.id, 'SELLER_OWNER', bizRestaurant.id);

    // 1. Unverified business CANNOT publish publicly
    const blockedPublish = await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${bizWholesale.id}/shop`)
      .set('Authorization', `Bearer ${sellerWholesale.accessToken}`)
      .send({
        displayName: 'Banadir Wholesale Mart',
        slug: 'banadir-wholesale-mart',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Bakara Market Block 2',
        supportsWholesale: true,
        isPublished: true,
      })
      .expect(400);
    expect(blockedPublish.body.code).toBe('BUSINESS_NOT_VERIFIED_FOR_PUBLICATION');

    // Saving as draft (isPublished: false) works, and stays hidden from public discovery
    await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${bizWholesale.id}/shop`)
      .set('Authorization', `Bearer ${sellerWholesale.accessToken}`)
      .send({
        displayName: 'Banadir Wholesale Mart',
        slug: 'banadir-wholesale-mart',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Bakara Market Block 2',
        supportsWholesale: true,
        isPublished: false,
      })
      .expect(200);

    const emptyPublicShops = await request(app.getHttpServer())
      .get('/api/v1/businesses/shops')
      .expect(200);
    expect(emptyPublicShops.body.items).toHaveLength(0);

    await request(app.getHttpServer())
      .get('/api/v1/businesses/shops/banadir-wholesale-mart')
      .expect(404);

    // 2. Cross-seller IDOR & SELLER_MANAGER least-privilege checks
    await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${bizWholesale.id}/shop`)
      .set('Authorization', `Bearer ${sellerRestaurant.accessToken}`)
      .send({
        displayName: 'Hijacked Shop',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Street 1',
      })
      .expect(403);

    await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${bizWholesale.id}/shop`)
      .set('Authorization', `Bearer ${managerStaff.accessToken}`)
      .send({
        displayName: 'Manager Edit Blocked',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Street 1',
      })
      .expect(403);

    // 3. Business type mismatch blocked
    const mismatchRes = await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${bizRestaurant.id}/shop`)
      .set('Authorization', `Bearer ${sellerRestaurant.accessToken}`)
      .send({
        displayName: 'Invalid Shop Under Restaurant',
        region: 'Woqooyi Galbeed',
        city: 'Hargeisa',
        addressLine: 'Independence Ave',
      })
      .expect(400);
    expect(mismatchRes.body.code).toBe('BUSINESS_TYPE_MISMATCH');

    // 4. Approve wholesaler & publish both Shop and Restaurant
    await prismaMock.business.update({
      where: { id: bizWholesale.id },
      data: {
        verificationStatus: VerificationStatus.APPROVED,
        isPubliclyActive: true,
        approvedAt: new Date(),
      },
    });

    await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${bizWholesale.id}/shop`)
      .set('Authorization', `Bearer ${sellerWholesale.accessToken}`)
      .send({
        displayName: 'Banadir Wholesale Mart',
        slug: 'banadir-wholesale-mart',
        tagline: 'Bulk & retail supplier',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Bakara Market Block 2',
        supportsRetail: true,
        supportsWholesale: true,
        operatingHours: { sat: { open: '08:00', close: '20:00', closed: false } },
        isPublished: true,
      })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${bizRestaurant.id}/restaurant`)
      .set('Authorization', `Bearer ${sellerRestaurant.accessToken}`)
      .send({
        displayName: 'Hargeisa Grill Kitchen',
        slug: 'hargeisa-grill-kitchen',
        cuisineType: 'Somali Traditional & Grill',
        region: 'Woqooyi Galbeed',
        city: 'Hargeisa',
        addressLine: 'Freedom Sq 14',
        minOrderUsd: 8,
        prepTimeMinutes: 25,
        isPublished: true,
      })
      .expect(200);

    const publicShops = await request(app.getHttpServer())
      .get('/api/v1/businesses/shops?city=Mogadishu&wholesaleOnly=true')
      .expect(200);
    expect(publicShops.body.items).toHaveLength(1);
    expect(publicShops.body.items[0].slug).toBe('banadir-wholesale-mart');

    await request(app.getHttpServer())
      .get('/api/v1/businesses/shops/banadir-wholesale-mart')
      .expect(200);

    const publicRestaurants = await request(app.getHttpServer())
      .get('/api/v1/businesses/restaurants?city=Hargeisa')
      .expect(200);
    expect(publicRestaurants.body.items).toHaveLength(1);
    expect(publicRestaurants.body.items[0].slug).toBe('hargeisa-grill-kitchen');

    // 5. MARKETING_ADMIN blocked (no sellers.verify); OPS_ADMIN hides shop -> immediately unpublished & audited
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/businesses/${bizWholesale.id}/visibility`)
      .set('Authorization', `Bearer ${marketingAdmin.accessToken}`)
      .send({ isPubliclyActive: false })
      .expect(403);

    const hidden = await request(app.getHttpServer())
      .patch(`/api/v1/admin/businesses/${bizWholesale.id}/visibility`)
      .set('Authorization', `Bearer ${opsAdmin.accessToken}`)
      .send({ isPubliclyActive: false, reason: 'Temporary policy hold' })
      .expect(200);
    expect(hidden.body.isPubliclyActive).toBe(false);
    expect(hidden.body.shop.isPublished).toBe(false);

    await request(app.getHttpServer())
      .get('/api/v1/businesses/shops/banadir-wholesale-mart')
      .expect(404);

    expect(
      prismaMock._stores.auditLogs.some(
        (log) =>
          log.action === 'ADMIN_BUSINESS_VISIBILITY_UPDATED' &&
          log.resourceId === bizWholesale.id,
      ),
    ).toBe(true);
  });
});
