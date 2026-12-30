import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  BusinessType,
  MediaAccessMode,
  MediaAssetStatus,
  MediaPurpose,
  MediaResourceType,
  RoleScope,
  UserAccountType,
  UserStatus,
  VerificationStatus,
} from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { generateTotpCode, hashPassword } from '../auth/crypto.util';
import { BusinessesModule } from '../businesses/businesses.module';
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
import { CatalogModule } from './catalog.module';

function matchCondition(value: unknown, cond: unknown): boolean {
  if (cond === null || cond === undefined) return value === cond;
  if (Array.isArray(cond)) return cond.includes(value);
  if (cond instanceof Date) return value === cond;
  if (typeof cond === 'object') {
    const c = cond as Record<string, unknown>;
    if ('equals' in c) return value === c.equals;
    if ('in' in c) return (c.in as unknown[]).includes(value);
    if ('notIn' in c) return !(c.notIn as unknown[]).includes(value);
    if ('not' in c) return !matchCondition(value, c.not);
    if ('lt' in c) return (value as number) < (c.lt as number);
    if ('lte' in c) return (value as number) <= (c.lte as number);
    if ('gt' in c) return (value as number) > (c.gt as number);
    if ('gte' in c) return (value as number) >= (c.gte as number);
    if ('contains' in c) {
      const insensitive = c.mode === 'insensitive';
      const hay = insensitive ? String(value).toLowerCase() : String(value);
      const needle = insensitive ? String(c.contains).toLowerCase() : String(c.contains);
      return hay.includes(needle);
    }
  }
  return value === cond;
}

function matchWhere(
  row: Record<string, unknown>,
  where: Record<string, unknown> | undefined,
  relationLoaders: Record<string, (row: Record<string, unknown>) => unknown>,
): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'AND') {
      if (!(cond as Record<string, unknown>[]).every((c) => matchWhere(row, c, relationLoaders)))
        return false;
      continue;
    }
    if (key === 'OR') {
      const list = cond as Record<string, unknown>[];
      if (list.length && !list.some((c) => matchWhere(row, c, relationLoaders))) return false;
      continue;
    }
    if (key === 'NOT') {
      if (matchWhere(row, cond as Record<string, unknown>, relationLoaders)) return false;
      continue;
    }
    if (relationLoaders[key]) {
      const rel = relationLoaders[key](row);
      if (Array.isArray(rel)) {
        if (!rel.some((r) => matchWhere(r as Record<string, unknown>, cond as any, relationLoaders)))
          return false;
      } else {
        if (!rel || !matchWhere(rel as Record<string, unknown>, cond as any, relationLoaders))
          return false;
      }
      continue;
    }
    if (!matchCondition(row[key], cond)) return false;
  }
  return true;
}

function applyOrderBy<T extends Record<string, unknown>>(
  rows: T[],
  orderBy: Record<string, 'asc' | 'desc'> | Record<string, 'asc' | 'desc'>[] | undefined,
): T[] {
  if (!orderBy) return rows;
  const clauses = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const clause of clauses) {
      const [field, direction] = Object.entries(clause)[0];
      const av = a[field];
      const bv = b[field];
      if (av === bv) continue;
      const cmp = (av as any) > (bv as any) ? 1 : -1;
      return direction === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

describe('Phase 10 — Category, Brand & Product Management Integration & Security (Supertest)', () => {
  let app: INestApplication;
  let users: Map<string, any>;
  let sessions: Map<string, any>;
  let roles: Map<string, any>;
  let permissions: Map<string, any>;
  let rolePermissions: Array<{ roleId: string; permissionId: string }>;
  let userRoles: Array<{ id: string; userId: string; roleId: string; businessId: string | null }>;
  let businesses: Map<string, any>;
  let categories: Map<string, any>;
  let brands: Map<string, any>;
  let products: Map<string, any>;
  let productImages: Map<string, any>;
  let productVariants: Map<string, any>;
  let productAttributes: Map<string, any>;
  let mediaAssets: Map<string, any>;
  let auditLogs: Array<any>;
  let prismaMock: any;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long';
    process.env.MFA_ENCRYPTION_KEY = 'test_mfa_encrypt_key_at_least_32_chars_long';

    users = new Map();
    sessions = new Map();
    roles = new Map();
    permissions = new Map();
    rolePermissions = [];
    userRoles = [];
    businesses = new Map();
    categories = new Map();
    brands = new Map();
    products = new Map();
    productImages = new Map();
    productVariants = new Map();
    productAttributes = new Map();
    mediaAssets = new Map();
    auditLogs = [];

    for (const perm of SYSTEM_PERMISSIONS) {
      const id = randomUUID();
      permissions.set(id, { id, ...perm, createdAt: new Date() });
    }
    const permByCode = new Map(Array.from(permissions.values()).map((p) => [p.code, p.id]));
    for (const roleDef of SYSTEM_ROLES) {
      const id = randomUUID();
      roles.set(id, {
        id,
        code: roleDef.code,
        name: roleDef.name,
        description: roleDef.description,
        scope: roleDef.scope as RoleScope,
        isSystem: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      for (const permCode of roleDef.permissions) {
        const permId = permByCode.get(permCode);
        if (permId) rolePermissions.push({ roleId: id, permissionId: permId });
      }
    }

    const relationLoaders = {
      category: (row: Record<string, any>) => (row.categoryId ? categories.get(row.categoryId) : null),
      brand: (row: Record<string, any>) => (row.brandId ? brands.get(row.brandId) : null),
      business: (row: Record<string, any>) => businesses.get(row.businessId) ?? null,
      parent: (row: Record<string, any>) => (row.parentId ? categories.get(row.parentId) : null),
      images: (row: Record<string, any>) =>
        Array.from(productImages.values()).filter((i) => i.productId === row.id),
      variants: (row: Record<string, any>) =>
        Array.from(productVariants.values()).filter((v) => v.productId === row.id),
      attributes: (row: Record<string, any>) =>
        Array.from(productAttributes.values()).filter((a) => a.productId === row.id),
    };

    const valueOf = (row: Record<string, any>, include: any): Record<string, any> => {
      if (!include) return { ...row };
      const result: Record<string, any> = { ...row };
      if (include.category) result.category = relationLoaders.category(row);
      if (include.brand) result.brand = relationLoaders.brand(row);
      if (include.business) result.business = relationLoaders.business(row);
      if (include.parent) result.parent = relationLoaders.parent(row);
      if (include.children) {
        result.children = Array.from(categories.values()).filter((c) => c.parentId === row.id);
      }
      if (include.images) result.images = relationLoaders.images(row);
      if (include.variants) result.variants = relationLoaders.variants(row);
      if (include.attributes) result.attributes = relationLoaders.attributes(row);
      return result;
    };

    const makeDelegate = (
      store: Map<string, any>,
      opts?: { uniqueKeys?: string[]; name?: string; defaults?: Record<string, unknown> },
    ) => {
      const defaults = opts?.defaults ?? {};
      const findMany = jest.fn(async ({ where, include, orderBy, skip, take }: any = {}) => {
        let rows = Array.from(store.values()).filter((row) => matchWhere(row, where, relationLoaders));
        rows = applyOrderBy(rows, orderBy);
        if (typeof skip === 'number') rows = rows.slice(skip);
        if (typeof take === 'number') rows = rows.slice(0, take);
        return rows.map((row) => valueOf(row, include));
      });
      return {
        findMany,
        count: jest.fn(async ({ where }: any = {}) =>
          Array.from(store.values()).filter((r) => matchWhere(r, where, relationLoaders)).length,
        ),
        groupBy: jest.fn(async ({ by, where, _count }: any = {}) => {
          const rows = Array.from(store.values()).filter((row) =>
            matchWhere(row, where, relationLoaders),
          );
          const groups = new Map<string, Record<string, any>>();
          for (const row of rows) {
            const key = (by as string[]).map((field) => String(row[field])).join('\u0000');
            let group = groups.get(key);
            if (!group) {
              group = {};
              for (const field of by as string[]) group[field] = row[field];
              if (_count) group._count = {};
              groups.set(key, group);
            }
            if (_count?._all) group._count._all = (group._count._all ?? 0) + 1;
          }
          return Array.from(groups.values());
        }),
        aggregate: jest.fn(async ({ where, _min, _max }: any = {}) => {
          const rows = Array.from(store.values()).filter((row) =>
            matchWhere(row, where, relationLoaders),
          );
          const result: Record<string, Record<string, unknown>> = {};
          const reduceField = (field: string, comparator: (a: any, b: any) => boolean) => {
            const values = rows
              .map((row) => row[field])
              .filter((value) => value !== null && value !== undefined);
            return values.length ? values.reduce((a, b) => (comparator(a, b) ? a : b)) : null;
          };
          if (_min) {
            result._min = {};
            for (const field of Object.keys(_min)) {
              if (_min[field]) result._min[field] = reduceField(field, (a, b) => a < b);
            }
          }
          if (_max) {
            result._max = {};
            for (const field of Object.keys(_max)) {
              if (_max[field]) result._max[field] = reduceField(field, (a, b) => a > b);
            }
          }
          return result;
        }),
        findUnique: jest.fn(async ({ where, include }: any = {}) => {
          const row = Array.from(store.values()).find((r) => {
            for (const [key, val] of Object.entries(where)) {
              if (r[key] !== val) return false;
            }
            return true;
          });
          return row ? valueOf(row, include) : null;
        }),
        findFirst: jest.fn(async ({ where }: any = {}) => {
          const row = Array.from(store.values()).find((r) => matchWhere(r, where, relationLoaders));
          return row ?? null;
        }),
        create: jest.fn(async ({ data }: any) => {
          const now = new Date();
          const row = { ...defaults, id: randomUUID(), createdAt: now, updatedAt: now, ...data };
          store.set(row.id, row);
          return { ...row };
        }),
        createMany: jest.fn(async ({ data }: any) => {
          const items = Array.isArray(data) ? data : [data];
          for (const item of items) {
            const now = new Date();
            const row = { ...defaults, id: randomUUID(), createdAt: now, updatedAt: now, ...item };
            store.set(row.id, row);
          }
          return { count: items.length };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const row = store.get(where.id)!;
          const next = { ...row, ...data, updatedAt: new Date() };
          store.set(where.id, next);
          return { ...next };
        }),
        delete: jest.fn(async ({ where }: any) => {
          const row = store.get(where.id);
          store.delete(where.id);
          return row;
        }),
        deleteMany: jest.fn(async ({ where }: any) => {
          let count = 0;
          for (const [id, row] of Array.from(store.entries())) {
            if (matchWhere(row, where, relationLoaders)) {
              store.delete(id);
              count += 1;
            }
          }
          return { count };
        }),
        upsert: jest.fn(async ({ where, create, update }: any) => {
          const row = Array.from(store.values()).find((r) =>
            Object.entries(where).every(([k, v]) => r[k] === v),
          );
          if (row) {
            const next = { ...row, ...update, updatedAt: new Date() };
            store.set(row.id, next);
            return { ...next };
          }
          const now = new Date();
          const created = { id: randomUUID(), createdAt: now, updatedAt: now, ...create };
          store.set(created.id, created);
          return { ...created };
        }),
      };
    };

    prismaMock = {
      ping: jest.fn().mockResolvedValue('up'),
      $transaction: async (arg: any) =>
        typeof arg === 'function' ? arg(prismaMock) : Promise.all(arg),
      user: {
        findUnique: jest.fn(async ({ where, include }: any) => {
          const found = where.id
            ? users.get(where.id)
            : where.email
              ? Array.from(users.values()).find((u) => u.email === where.email)
              : null;
          if (!found) return null;
          if (!include?.userRoles) return found;
          const assigned = userRoles
            .filter((ur) => ur.userId === found.id)
            .map((ur) => {
              const role = roles.get(ur.roleId);
              const rp = rolePermissions
                .filter((x) => x.roleId === ur.roleId)
                .map((x) => ({ permission: permissions.get(x.permissionId) }));
              return { ...ur, role: { ...role, rolePermissions: rp } };
            });
          return { ...found, userRoles: assigned };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const row = users.get(where.id);
          const next = { ...row, ...data, updatedAt: new Date() };
          users.set(where.id, next);
          return next;
        }),
      },
      session: {
        create: jest.fn(async ({ data }: any) => {
          const row = {
            id: randomUUID(),
            revokedAt: null,
            revokeReason: null,
            lastUsedAt: null,
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          sessions.set(row.id, row);
          return row;
        }),
        findUnique: jest.fn(async ({ where, include }: any) => {
          const row = sessions.get(where.id);
          if (!row) return null;
          if (!include?.user) return row;
          return { ...row, user: users.get(row.userId) ?? null };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const row = sessions.get(where.id);
          const next = { ...row, ...data, updatedAt: new Date() };
          sessions.set(where.id, next);
          return next;
        }),
        updateMany: jest.fn(async () => ({ count: 0 })),
      },
      userRole: {
        findMany: jest.fn(async ({ where }: any) =>
          userRoles
            .filter((ur) => !where?.userId || ur.userId === where.userId)
            .map((ur) => {
              const role = roles.get(ur.roleId);
              const rp = rolePermissions
                .filter((x) => x.roleId === ur.roleId)
                .map((x) => ({ permission: permissions.get(x.permissionId) }));
              return { ...ur, role: { ...role, rolePermissions: rp } };
            }),
        ),
      },
      securityEvent: { create: jest.fn(async () => ({ id: randomUUID() })) },
      auditLog: {
        create: jest.fn(async ({ data }: any) => {
          const row = { id: randomUUID(), ...data, createdAt: new Date() };
          auditLogs.push(row);
          return row;
        }),
      },
      platformSetting: { findMany: jest.fn().mockResolvedValue([]) },
      featureFlag: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      business: {
        findUnique: jest.fn(async ({ where }: any) => businesses.get(where.id) ?? null),
      },
      mediaAsset: {
        findUnique: jest.fn(async ({ where }: any) => {
          if (where.assetKey) {
            return (
              Array.from(mediaAssets.values()).find((m) => m.assetKey === where.assetKey) ?? null
            );
          }
          return mediaAssets.get(where.id) ?? null;
        }),
        findMany: jest.fn(async ({ where }: any = {}) => {
          const keys: string[] | undefined = where?.assetKey?.in;
          return Array.from(mediaAssets.values())
            .filter((m) => (keys ? keys.includes(m.assetKey) : true))
            .filter((m) => (where?.accessMode ? m.accessMode === where.accessMode : true))
            .filter((m) => (where?.status ? m.status === where.status : true))
            .filter((m) => (where?.deletedAt === null ? m.deletedAt === null : true))
            .map((m) => ({ assetKey: m.assetKey, secureUrl: m.secureUrl }));
        }),
      },
      category: makeDelegate(categories, {
        name: 'category',
        defaults: { sortOrder: 0, isActive: true },
      }),
      brand: makeDelegate(brands, {
        name: 'brand',
        defaults: { isVerified: false, isActive: true },
      }),
      product: makeDelegate(products, {
        name: 'product',
        defaults: {
          status: 'DRAFT',
          currency: 'USD',
          supportsRetail: true,
          supportsWholesale: false,
          stockQty: 0,
          reservedQty: 0,
          lowStockThreshold: 5,
          totalSold: 0,
          ratingAvg: 0,
          ratingCount: 0,
          isFeatured: false,
        },
      }),
      productImage: makeDelegate(productImages, {
        name: 'productImage',
        defaults: { sortOrder: 0, isPrimary: false, altText: null },
      }),
      productVariant: makeDelegate(productVariants, {
        name: 'productVariant',
        defaults: {
          reservedQty: 0,
          stockQty: 0,
          isDefault: false,
          isActive: true,
          sortOrder: 0,
          attributes: null,
        },
      }),
      productAttribute: makeDelegate(productAttributes, {
        name: 'productAttribute',
        defaults: { sortOrder: 0 },
      }),
    };

    const redisMock = {
      ping: jest.fn().mockResolvedValue('up'),
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
      incr: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 400 }]),
        PrismaModule,
        RedisModule,
        RbacModule,
        AuthModule,
        BusinessesModule,
        CatalogModule,
        PlatformModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .overrideProvider(RedisService)
      .useValue(redisMock)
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

  async function seedUser(opts: {
    email: string;
    accountType: UserAccountType;
    roleCode: string;
    businessId?: string | null;
  }): Promise<string> {
    const id = randomUUID();
    const passwordHash = await hashPassword('StrongPass123!');
    users.set(id, {
      id,
      fullName: opts.email.split('@')[0],
      email: opts.email,
      phone: null,
      passwordHash,
      accountType: opts.accountType,
      status: UserStatus.ACTIVE,
      locale: 'en',
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: null,
      mfaEnabled: false,
      mfaSecretEncrypted: null,
      mfaBackupCodesHash: [],
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const role = Array.from(roles.values()).find((r) => r.code === opts.roleCode)!;
    userRoles.push({
      id: randomUUID(),
      userId: id,
      roleId: role.id,
      businessId: opts.businessId ?? null,
    });
    return id;
  }

  async function loginMarketplace(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: email, password: 'StrongPass123!' })
      .expect(200);
    return res.body.accessToken as string;
  }

  async function loginAdmin(email: string): Promise<string> {
    const step1 = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ identifier: email, password: 'StrongPass123!' })
      .expect(200);
    const code = generateTotpCode(step1.body.manualSecret as string);
    const step2 = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/mfa/verify')
      .send({ challengeToken: step1.body.challengeToken, code })
      .expect(200);
    return step2.body.accessToken as string;
  }

  function seedBusiness(id: string, ownerUserId: string, eligible: boolean) {
    businesses.set(id, {
      id,
      ownerUserId,
      legalName: `Business ${id}`,
      displayName: `Mart ${id}`,
      slug: `mart-${id}`,
      businessType: BusinessType.RETAIL_SHOP,
      verificationStatus: eligible ? VerificationStatus.APPROVED : VerificationStatus.DRAFT,
      isPubliclyActive: eligible,
      region: 'Banadir',
      city: 'Mogadishu',
      contactPhone: '+252615000000',
      contactEmail: `${id}@dukaamo.so`,
      approvedAt: eligible ? new Date() : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  function seedMediaAsset(opts: {
    assetKey: string;
    accessMode: MediaAccessMode;
    status: MediaAssetStatus;
    businessId: string | null;
    ownerUserId: string;
  }) {
    const id = randomUUID();
    mediaAssets.set(id, {
      id,
      ownerUserId: opts.ownerUserId,
      businessId: opts.businessId,
      applicationId: null,
      purpose: MediaPurpose.PRODUCT_IMAGE,
      accessMode: opts.accessMode,
      resourceType: MediaResourceType.IMAGE,
      provider: 'cloudinary',
      publicId: opts.assetKey.replace(/\//g, '_'),
      assetKey: opts.assetKey,
      fileName: 'image.png',
      mimeType: 'image/png',
      byteSize: 1024,
      width: 800,
      height: 800,
      format: 'png',
      cloudinaryVersion: '1700000000',
      secureUrl: 'https://res.cloudinary.com/dukaamo-test-cloud/image/upload/sample.png',
      status: opts.status,
      confirmedAt: new Date(),
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return id;
  }

  it('enforces catalog lifecycle, moderation, taxonomy, pricing, media and cross-business security rules', async () => {
    const bizAId = randomUUID();
    const bizBId = randomUUID();
    const sellerAId = await seedUser({
      email: 'seller-a@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizAId,
    });
    const sellerBId = await seedUser({
      email: 'seller-b@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizBId,
    });
    await seedUser({
      email: 'ops-catalog@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'OPS_ADMIN',
    });
    await seedUser({
      email: 'marketing-catalog@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'MARKETING_ADMIN',
    });

    seedBusiness(bizAId, sellerAId, true);
    seedBusiness(bizBId, sellerBId, true);

    const publicAssetKey = 'dukaamo/products/rice-25kg.png';
    seedMediaAsset({
      assetKey: publicAssetKey,
      accessMode: MediaAccessMode.PUBLIC,
      status: MediaAssetStatus.READY,
      businessId: bizAId,
      ownerUserId: sellerAId,
    });
    const privateAssetKey = 'dukaamo/kyc/seller-a-license.pdf';
    seedMediaAsset({
      assetKey: privateAssetKey,
      accessMode: MediaAccessMode.AUTHENTICATED,
      status: MediaAssetStatus.READY,
      businessId: bizAId,
      ownerUserId: sellerAId,
    });

    const tokenA = await loginMarketplace('seller-a@dukaamo.so');
    const tokenB = await loginMarketplace('seller-b@dukaamo.so');
    const opsToken = await loginAdmin('ops-catalog@dukaamo.so');
    const marketingToken = await loginAdmin('marketing-catalog@dukaamo.so');

    // 1. Admin taxonomy: create parent + child category and a brand
    const parentCategory = await request(app.getHttpServer())
      .post('/api/v1/admin/catalog/categories')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ nameEn: 'Groceries & Staples', nameSo: 'Cuntooyinka', sortOrder: 1 })
      .expect(201);
    expect(parentCategory.body.slug).toBeTruthy();
    expect(parentCategory.body.isActive).toBe(true);

    const childCategory = await request(app.getHttpServer())
      .post('/api/v1/admin/catalog/categories')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ nameEn: 'Rice & Grains', nameSo: 'Bariis', parentId: parentCategory.body.id })
      .expect(201);
    expect(childCategory.body.parentId).toBe(parentCategory.body.id);

    const brand = await request(app.getHttpServer())
      .post('/api/v1/admin/catalog/brands')
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ name: 'Banadir Foods' })
      .expect(201);
    expect(brand.body.slug).toBeTruthy();

    // Category cycle prevention + orphan guard
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/catalog/categories/${parentCategory.body.id}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ parentId: parentCategory.body.id })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/catalog/categories/${childCategory.body.id}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ parentId: randomUUID() })
      .expect(400);

    // RBAC: MARKETING_ADMIN lacks catalog management permissions
    await request(app.getHttpServer())
      .post('/api/v1/admin/catalog/categories')
      .set('Authorization', `Bearer ${marketingToken}`)
      .send({ nameEn: 'Forbidden', nameSo: 'Mamnuuc' })
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/admin/catalog/products')
      .set('Authorization', `Bearer ${marketingToken}`)
      .expect(403);

    // 2. Seller pricing + media validation
    await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ businessId: bizAId, name: 'No price', categoryId: childCategory.body.id })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        businessId: bizAId,
        name: 'Private asset',
        categoryId: childCategory.body.id,
        retailPrice: 10,
        images: [{ assetKey: privateAssetKey }],
      })
      .expect(400);

    // Cross-business creation is blocked by CASL
    await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        businessId: bizAId,
        name: 'Cross tenant',
        categoryId: childCategory.body.id,
        retailPrice: 10,
      })
      .expect(403);

    // 3. Seller creates a valid draft product
    const created = await request(app.getHttpServer())
      .post('/api/v1/seller/products')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        businessId: bizAId,
        name: 'Premium Basmati Rice 25kg',
        categoryId: childCategory.body.id,
        brandId: brand.body.id,
        sku: 'RICE-25KG',
        retailPrice: 24.99,
        wholesalePrice: 21.5,
        wholesaleMinQty: 10,
        stockQty: 50,
        supportsRetail: true,
        supportsWholesale: true,
        images: [{ assetKey: publicAssetKey, isPrimary: true }],
        variants: [
          { sku: 'RICE-25KG-WHITE', name: '25kg White', retailPrice: 24.99, stockQty: 50 },
        ],
        attributes: [{ name: 'Origin', value: 'Somalia' }],
      })
      .expect(201);
    expect(created.body.status).toBe('DRAFT');
    expect(created.body.availableQty).toBe(50);
    expect(created.body.primaryImageAssetKey).toBe(publicAssetKey);
    expect(created.body.category.id).toBe(childCategory.body.id);
    expect(created.body.variants).toHaveLength(1);
    const productId = created.body.id as string;
    const productSlug = created.body.slug as string;

    // Draft is not publicly visible
    const hiddenList = await request(app.getHttpServer())
      .get('/api/v1/catalog/products')
      .expect(200);
    expect(hiddenList.body.items).toHaveLength(0);

    // 4. Seller lifecycle: submit → admin approve → seller publish
    await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${productId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'PUBLISHED' })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${productId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'PENDING_REVIEW' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/catalog/products/${productId}/moderate`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ decision: 'REJECT' })
      .expect(400);

    const approved = await request(app.getHttpServer())
      .patch(`/api/v1/admin/catalog/products/${productId}/moderate`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ decision: 'APPROVE', note: 'Looks good' })
      .expect(200);
    expect(approved.body.status).toBe('APPROVED');

    const published = await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${productId}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'PUBLISHED' })
      .expect(200);
    expect(published.body.status).toBe('PUBLISHED');
    expect(published.body.publishedAt).toBeTruthy();

    // 5. Public discovery now surfaces the product
    const publicList = await request(app.getHttpServer())
      .get('/api/v1/catalog/products')
      .query({ search: 'basmati', channel: 'retail' })
      .expect(200);
    expect(publicList.body.items.some((p: any) => p.slug === productSlug)).toBe(true);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/catalog/products/${productSlug}`)
      .expect(200);
    expect(detail.body.id).toBe(productId);
    expect(detail.body.business.id).toBe(bizAId);
    expect(detail.body.images).toHaveLength(1);

    const categoriesList = await request(app.getHttpServer())
      .get('/api/v1/catalog/categories')
      .expect(200);
    expect(categoriesList.body.items.length).toBeGreaterThanOrEqual(2);

    const categoryDetail = await request(app.getHttpServer())
      .get(`/api/v1/catalog/categories/${parentCategory.body.slug}`)
      .expect(200);
    expect(categoryDetail.body.children.some((c: any) => c.id === childCategory.body.id)).toBe(true);

    const suggestions = await request(app.getHttpServer())
      .get('/api/v1/catalog/search/suggestions')
      .query({ q: 'rice' })
      .expect(200);
    expect(suggestions.body.query).toBe('rice');
    expect(suggestions.body.products.some((p: any) => p.id === productId)).toBe(true);

    // 5b. Phase 12 — discovery facets reflect the applied, publicly-eligible filter set
    const facets = await request(app.getHttpServer())
      .get('/api/v1/catalog/search/facets')
      .expect(200);
    expect(facets.body.total).toBe(1);
    expect(facets.body.categories.some((c: any) => c.slug === childCategory.body.slug)).toBe(true);
    expect(facets.body.brands.some((b: any) => b.slug === brand.body.slug)).toBe(true);
    expect(facets.body.channels).toEqual({ retail: 1, wholesale: 1 });
    expect(facets.body.availability).toEqual({ inStock: 1, outOfStock: 0 });
    expect(facets.body.priceRange).toEqual({ min: 24.99, max: 24.99 });

    // 5c. Phase 12 — sponsored labeling hook: no fabricated placements by default
    expect(publicList.body.items[0].sponsored).toBe(false);
    const sponsoredOnly = await request(app.getHttpServer())
      .get('/api/v1/catalog/products')
      .query({ sponsored: 'true' })
      .expect(200);
    expect(sponsoredOnly.body.items).toHaveLength(0);

    // 5d. Phase 12 — suggestion limit is honored by the endpoint contract
    const limitedSuggestions = await request(app.getHttpServer())
      .get('/api/v1/catalog/search/suggestions')
      .query({ q: 'rice', limit: 1 })
      .expect(200);
    expect(limitedSuggestions.body.products.length).toBeLessThanOrEqual(1);

    // 6. Inventory safeguards — reserved stock cannot be undercut
    const stored = products.get(productId)!;
    products.set(productId, { ...stored, reservedQty: 45 });
    await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${productId}/inventory`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ stockQty: 10 })
      .expect(400);

    const restocked = await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${productId}/inventory`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ stockQty: 45 })
      .expect(200);
    expect(restocked.body.status).toBe('OUT_OF_STOCK');

    const backInStock = await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${productId}/inventory`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ stockQty: 120 })
      .expect(200);
    expect(backInStock.body.status).toBe('PUBLISHED');

    // 7. Cross-business isolation on read + write
    await request(app.getHttpServer())
      .get(`/api/v1/seller/products/${productId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/seller/products/${productId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Hijacked' })
      .expect(403);

    // 8. Published products must be archived before deletion
    await request(app.getHttpServer())
      .delete(`/api/v1/seller/products/${productId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(400);

    // 9. Category/brand deletion guarded by references
    await request(app.getHttpServer())
      .delete(`/api/v1/admin/catalog/categories/${childCategory.body.id}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .delete(`/api/v1/admin/catalog/brands/${brand.body.id}`)
      .set('Authorization', `Bearer ${opsToken}`)
      .expect(400);

    // 10. Moderation + taxonomy mutations are audited
    expect(auditLogs.some((log) => log.action === 'PRODUCT_MODERATION_APPROVE')).toBe(true);
    expect(auditLogs.some((log) => log.action === 'CATEGORY_CREATED')).toBe(true);
    expect(auditLogs.some((log) => log.action === 'BRAND_CREATED')).toBe(true);

    // 11. Admin force-unpublish and public disappearance
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/catalog/products/${productId}/status`)
      .set('Authorization', `Bearer ${opsToken}`)
      .send({ status: 'PAUSED', reason: 'Policy review' })
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/catalog/products/${productSlug}`)
      .expect(404);
  }, 30_000);
});
