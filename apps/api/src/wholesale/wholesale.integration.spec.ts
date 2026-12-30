import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  BusinessType,
  RoleScope,
  UserAccountType,
  UserStatus,
  VerificationStatus,
} from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { hashPassword } from '../auth/crypto.util';
import { BusinessesModule } from '../businesses/businesses.module';
import { CatalogModule } from '../catalog/catalog.module';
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
import { WholesaleModule } from './wholesale.module';

const DAY_MS = 24 * 60 * 60 * 1000;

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
        if (!rel.some((r) => matchWhere(r as Record<string, unknown>, cond as never, relationLoaders)))
          return false;
      } else {
        if (!rel || !matchWhere(rel as Record<string, unknown>, cond as never, relationLoaders))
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
      const cmp = (av as never) > (bv as never) ? 1 : -1;
      return direction === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

describe('Phase 11 — Wholesale & Retail Engine Integration & Security (Supertest)', () => {
  let app: INestApplication;
  let users: Map<string, any>;
  let sessions: Map<string, any>;
  let roles: Map<string, any>;
  let permissions: Map<string, any>;
  let rolePermissions: Array<{ roleId: string; permissionId: string }>;
  let userRoles: Array<{ id: string; userId: string; roleId: string; businessId: string | null }>;
  let businesses: Map<string, any>;
  let shopProfiles: Map<string, any>;
  let products: Map<string, any>;
  let productVariants: Map<string, any>;
  let rfqRequests: Map<string, any>;
  let rfqQuotations: Map<string, any>;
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
    shopProfiles = new Map();
    products = new Map();
    productVariants = new Map();
    rfqRequests = new Map();
    rfqQuotations = new Map();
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

    const relationLoaders: Record<string, (row: Record<string, any>) => unknown> = {
      business: (row) => businesses.get(row.businessId) ?? null,
      shopProfile: (row) =>
        Array.from(shopProfiles.values()).find(
          (s) => s.businessId === (row.id ?? row.businessId),
        ) ?? null,
      variants: (row) =>
        Array.from(productVariants.values()).filter((v) => v.productId === row.id),
      variant: (row) => (row.variantId ? productVariants.get(row.variantId) : null),
      supplier: (row) => businesses.get(row.supplierBusinessId) ?? null,
      product: (row) => products.get(row.productId) ?? null,
      quotations: (row) =>
        Array.from(rfqQuotations.values())
          .filter((q) => q.rfqId === row.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    };

    const valueOf = (row: Record<string, any>, include: any): Record<string, any> => {
      if (!include) return { ...row };
      const result: Record<string, any> = { ...row };
      if (include.business) result.business = relationLoaders.business(row);
      if (include.shopProfile) result.shopProfile = relationLoaders.shopProfile(row);
      if (include.variants) result.variants = relationLoaders.variants(row);
      if (include.variant) result.variant = relationLoaders.variant(row);
      if (include.supplier) result.supplier = relationLoaders.supplier(row);
      if (include.product) result.product = relationLoaders.product(row);
      if (include.quotations) result.quotations = relationLoaders.quotations(row);
      return result;
    };

    const makeDelegate = (store: Map<string, any>, defaults: Record<string, unknown> = {}) => ({
      findMany: jest.fn(async ({ where, include, orderBy, skip, take }: any = {}) => {
        let rows = Array.from(store.values()).filter((row) => matchWhere(row, where, relationLoaders));
        rows = applyOrderBy(rows, orderBy);
        if (typeof skip === 'number') rows = rows.slice(skip);
        if (typeof take === 'number') rows = rows.slice(0, take);
        return rows.map((row) => valueOf(row, include));
      }),
      count: jest.fn(
        async ({ where }: any = {}) =>
          Array.from(store.values()).filter((r) => matchWhere(r, where, relationLoaders)).length,
      ),
      findUnique: jest.fn(async ({ where, include }: any = {}) => {
        const row = Array.from(store.values()).find((r) =>
          Object.entries(where).every(([k, v]) => r[k] === v),
        );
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
      update: jest.fn(async ({ where, data }: any) => {
        const row = store.get(where.id)!;
        const next = { ...row, ...data, updatedAt: new Date() };
        store.set(where.id, next);
        return { ...next };
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const [id, row] of Array.from(store.entries())) {
          if (matchWhere(row, where, relationLoaders)) {
            store.set(id, { ...row, ...data, updatedAt: new Date() });
            count += 1;
          }
        }
        return { count };
      }),
      delete: jest.fn(async ({ where }: any) => {
        const row = store.get(where.id);
        store.delete(where.id);
        return row;
      }),
    });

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
      business: makeDelegate(businesses, { approvedAt: null }),
      shopProfile: makeDelegate(shopProfiles, {}),
      product: makeDelegate(products, {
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
        pricingTiers: null,
        retailPrice: null,
        wholesalePrice: null,
        wholesaleMinQty: null,
      }),
      productVariant: makeDelegate(productVariants, {
        reservedQty: 0,
        stockQty: 0,
        isDefault: false,
        isActive: true,
        sortOrder: 0,
        attributes: null,
      }),
      rfqRequest: makeDelegate(rfqRequests, { currency: 'USD' }),
      rfqQuotation: makeDelegate(rfqQuotations, { currency: 'USD' }),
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
        WholesaleModule,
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

  function seedBusiness(opts: {
    id: string;
    ownerUserId: string;
    slug: string;
    eligible: boolean;
    city?: string;
  }) {
    businesses.set(opts.id, {
      id: opts.id,
      ownerUserId: opts.ownerUserId,
      legalName: `Business ${opts.slug}`,
      displayName: `Supplier ${opts.slug}`,
      slug: opts.slug,
      businessType: BusinessType.WHOLESALER,
      verificationStatus: opts.eligible ? VerificationStatus.APPROVED : VerificationStatus.DRAFT,
      isPubliclyActive: opts.eligible,
      region: 'Banadir',
      city: opts.city ?? 'Mogadishu',
      contactPhone: '+252615000000',
      contactEmail: `${opts.slug}@dukaamo.so`,
      approvedAt: opts.eligible ? new Date() : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  function seedShopProfile(opts: {
    businessId: string;
    slug: string;
    supportsWholesale: boolean;
    supportsRetail?: boolean;
    isPublished?: boolean;
  }) {
    const id = randomUUID();
    shopProfiles.set(id, {
      id,
      businessId: opts.businessId,
      displayName: `Shop ${opts.slug}`,
      slug: opts.slug,
      tagline: 'Bulk groceries',
      description: 'Wholesale supplier of staples',
      logoAssetKey: null,
      bannerAssetKey: null,
      region: 'Banadir',
      city: 'Mogadishu',
      district: null,
      addressLine: 'Bakara Market',
      operatingHours: {},
      returnPolicy: null,
      shippingPolicy: null,
      supportsRetail: opts.supportsRetail ?? true,
      supportsWholesale: opts.supportsWholesale,
      isPublished: opts.isPublished ?? true,
      publishedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return id;
  }

  function seedProduct(opts: Record<string, any>): string {
    const id = randomUUID();
    products.set(id, {
      id,
      slug: `product-${id.slice(0, 8)}`,
      name: 'Staples Bulk Pack',
      sku: null,
      shortDescription: null,
      status: 'PUBLISHED',
      currency: 'USD',
      supportsRetail: true,
      supportsWholesale: true,
      stockQty: 500,
      reservedQty: 0,
      lowStockThreshold: 5,
      totalSold: 0,
      ratingAvg: 4.5,
      ratingCount: 3,
      isFeatured: false,
      pricingTiers: null,
      retailPrice: null,
      wholesalePrice: null,
      wholesaleMinQty: null,
      publishedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
      ...opts,
    });
    return id;
  }

  function seedVariant(opts: Record<string, any>): string {
    const id = randomUUID();
    productVariants.set(id, {
      id,
      sku: 'VAR-1',
      name: 'Variant',
      retailPrice: null,
      wholesalePrice: null,
      stockQty: 100,
      reservedQty: 0,
      attributes: null,
      isDefault: false,
      isActive: true,
      sortOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...opts,
    });
    return id;
  }

  it('calculates prices server-side, enforces MOQ, and secures the RFQ/quotation lifecycle', async () => {
    // ── Seed two wholesale suppliers (A eligible, B not yet approved) ──
    const bizAId = randomUUID();
    const bizBId = randomUUID();
    const sellerAId = await seedUser({
      email: 'supplier-a@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizAId,
    });
    const sellerBId = await seedUser({
      email: 'supplier-b@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizBId,
    });
    await seedUser({
      email: 'buyer-one@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    await seedUser({
      email: 'buyer-two@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });

    seedBusiness({ id: bizAId, ownerUserId: sellerAId, slug: 'supplier-a', eligible: true });
    seedBusiness({ id: bizBId, ownerUserId: sellerBId, slug: 'supplier-b', eligible: false });
    seedShopProfile({ businessId: bizAId, slug: 'supplier-a', supportsWholesale: true });
    seedShopProfile({ businessId: bizBId, slug: 'supplier-b', supportsWholesale: true });

    // Flagship product with tiered wholesale pricing (node: server-authoritative)
    const productId = seedProduct({
      businessId: bizAId,
      name: 'Basmati Rice 25kg',
      slug: 'basmati-rice-25kg',
      categoryId: randomUUID(),
      retailPrice: 24.99,
      wholesalePrice: 21.5,
      wholesaleMinQty: 10,
      stockQty: 500,
      supportsRetail: true,
      supportsWholesale: true,
      pricingTiers: [
        { minQty: 10, maxQty: 49, unitPrice: 20 },
        { minQty: 50, maxQty: null, unitPrice: 18 },
      ],
    });
    // Wholesale-only product (no retail channel)
    const wholesaleOnlyId = seedProduct({
      businessId: bizAId,
      name: 'Wholesale Only Flour',
      slug: 'wholesale-only-flour',
      retailPrice: null,
      wholesalePrice: 30,
      wholesaleMinQty: 5,
      supportsRetail: false,
      supportsWholesale: true,
    });
    // Draft product must not be quotable
    const draftProductId = seedProduct({
      businessId: bizAId,
      name: 'Draft Item',
      slug: 'draft-item',
      status: 'DRAFT',
      retailPrice: 5,
      wholesalePrice: 4,
      wholesaleMinQty: 10,
    });
    // Retail-only product cannot receive RFQs
    const retailOnlyId = seedProduct({
      businessId: bizAId,
      name: 'Retail Only Snack',
      slug: 'retail-only-snack',
      retailPrice: 3.5,
      supportsRetail: true,
      supportsWholesale: false,
      wholesaleMinQty: null,
    });
    // Variant-priced product
    const variantProductId = seedProduct({
      businessId: bizAId,
      name: 'Variant Pack',
      slug: 'variant-pack',
      retailPrice: 12,
      wholesalePrice: 11,
      wholesaleMinQty: 5,
      supportsRetail: true,
      supportsWholesale: true,
    });
    const activeVariantId = seedVariant({
      productId: variantProductId,
      name: 'Active',
      wholesalePrice: 9,
      retailPrice: 11,
      isActive: true,
    });
    const inactiveVariantId = seedVariant({
      productId: variantProductId,
      name: 'Inactive',
      wholesalePrice: 9,
      retailPrice: 11,
      isActive: false,
    });

    const buyerOneToken = await loginMarketplace('buyer-one@dukaamo.so');
    const buyerTwoToken = await loginMarketplace('buyer-two@dukaamo.so');
    const supplierAToken = await loginMarketplace('supplier-a@dukaamo.so');
    const supplierBToken = await loginMarketplace('supplier-b@dukaamo.so');

    // ── 1. Server-authoritative pricing engine ──
    const retailQuote = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${productId}/quote`)
      .send({ channel: 'retail', quantity: 1 })
      .expect(201);
    expect(retailQuote.body.unitPrice).toBe(24.99);
    expect(retailQuote.body.minOrderQty).toBe(1);
    expect(retailQuote.body.bulkDiscountPercent).toBe(0);

    const belowMoq = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${productId}/quote`)
      .send({ channel: 'wholesale', quantity: 5 })
      .expect(400);
    expect(belowMoq.body.code).toBe('MOQ_NOT_MET');

    const tierOne = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${productId}/quote`)
      .send({ channel: 'wholesale', quantity: 20 })
      .expect(201);
    expect(tierOne.body.unitPrice).toBe(20);
    expect(tierOne.body.subtotal).toBe(400);
    expect(tierOne.body.listUnitPrice).toBe(21.5);
    expect(tierOne.body.bulkDiscountPercent).toBe(6.98);
    expect(tierOne.body.availableQty).toBe(500);
    expect(tierOne.body.inStock).toBe(true);

    const tierTwo = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${productId}/quote`)
      .send({ channel: 'wholesale', quantity: 60 })
      .expect(201);
    expect(tierTwo.body.unitPrice).toBe(18);
    expect(tierTwo.body.bulkDiscountPercent).toBe(16.28);

    const channelBlocked = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${wholesaleOnlyId}/quote`)
      .send({ channel: 'retail', quantity: 5 })
      .expect(400);
    expect(channelBlocked.body.code).toBe('CHANNEL_NOT_SUPPORTED');

    await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${draftProductId}/quote`)
      .send({ channel: 'wholesale', quantity: 10 })
      .expect(404);

    const variantQuote = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${variantProductId}/quote`)
      .send({ channel: 'wholesale', quantity: 5, variantId: activeVariantId })
      .expect(201);
    expect(variantQuote.body.unitPrice).toBe(9);

    const inactiveVariant = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${variantProductId}/quote`)
      .send({ channel: 'wholesale', quantity: 5, variantId: inactiveVariantId })
      .expect(400);
    expect(inactiveVariant.body.code).toBe('VARIANT_NOT_AVAILABLE');

    // Availability is derived from stock minus reservations
    products.set(productId, { ...products.get(productId)!, reservedQty: 499 });
    const tightStock = await request(app.getHttpServer())
      .post(`/api/v1/wholesale/products/${productId}/quote`)
      .send({ channel: 'wholesale', quantity: 10 })
      .expect(201);
    expect(tightStock.body.availableQty).toBe(1);
    expect(tightStock.body.inStock).toBe(false);
    products.set(productId, { ...products.get(productId)!, reservedQty: 0 });

    // ── 2. Supplier directory exposes only verified + published wholesale suppliers ──
    const suppliers = await request(app.getHttpServer())
      .get('/api/v1/wholesale/suppliers')
      .query({ channel: 'wholesale' })
      .expect(200);
    expect(suppliers.body.items.some((s: any) => s.businessId === bizAId)).toBe(true);
    expect(suppliers.body.items.some((s: any) => s.businessId === bizBId)).toBe(false);

    const supplierDetail = await request(app.getHttpServer())
      .get('/api/v1/wholesale/suppliers/supplier-a')
      .expect(200);
    expect(supplierDetail.body.businessId).toBe(bizAId);
    expect(supplierDetail.body.wholesaleMinQty).toBe(5);

    await request(app.getHttpServer()).get('/api/v1/wholesale/suppliers/supplier-b').expect(404);

    const supplierProducts = await request(app.getHttpServer())
      .get('/api/v1/wholesale/suppliers/supplier-a/products')
      .query({ channel: 'wholesale' })
      .expect(200);
    expect(supplierProducts.body.items.length).toBeGreaterThanOrEqual(1);
    expect(supplierProducts.body.items.every((p: any) => p.supportsWholesale)).toBe(true);

    // ── 3. Buyer RFQ creation with validation ──
    const rfqCreate = await request(app.getHttpServer())
      .post('/api/v1/buyer/rfqs')
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .send({ productId, quantity: 100, targetUnitPrice: 17.5, message: 'Need 100 sacks' })
      .expect(201);
    expect(rfqCreate.body.status).toBe('OPEN');
    expect(rfqCreate.body.supplierBusinessId).toBe(bizAId);
    expect(rfqCreate.body.quantity).toBe(100);
    const rfqId = rfqCreate.body.id as string;

    const rfqBelowMoq = await request(app.getHttpServer())
      .post('/api/v1/buyer/rfqs')
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .send({ productId, quantity: 3 })
      .expect(400);
    expect(rfqBelowMoq.body.code).toBe('MOQ_NOT_MET');

    const retailOnlyRfq = await request(app.getHttpServer())
      .post('/api/v1/buyer/rfqs')
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .send({ productId: retailOnlyId, quantity: 10 })
      .expect(400);
    expect(retailOnlyRfq.body.code).toBe('RFQ_NOT_SUPPORTED');

    // Sellers lack the quotes.request permission on the buyer surface
    await request(app.getHttpServer())
      .post('/api/v1/buyer/rfqs')
      .set('Authorization', `Bearer ${supplierAToken}`)
      .send({ productId, quantity: 10 })
      .expect(403);

    const buyerOneList = await request(app.getHttpServer())
      .get('/api/v1/buyer/rfqs')
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .expect(200);
    expect(buyerOneList.body.items).toHaveLength(1);

    // Cross-buyer isolation (CASL ownership)
    await request(app.getHttpServer())
      .get(`/api/v1/buyer/rfqs/${rfqId}`)
      .set('Authorization', `Bearer ${buyerTwoToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/buyer/rfqs/${rfqId}/status`)
      .set('Authorization', `Bearer ${buyerTwoToken}`)
      .send({ status: 'CANCELLED' })
      .expect(403);

    // ── 4. Supplier inbox is business-scoped ──
    const supplierAList = await request(app.getHttpServer())
      .get('/api/v1/seller/rfqs')
      .set('Authorization', `Bearer ${supplierAToken}`)
      .expect(200);
    expect(supplierAList.body.items).toHaveLength(1);

    const supplierBList = await request(app.getHttpServer())
      .get('/api/v1/seller/rfqs')
      .set('Authorization', `Bearer ${supplierBToken}`)
      .expect(200);
    expect(supplierBList.body.items).toHaveLength(0);

    await request(app.getHttpServer())
      .get(`/api/v1/seller/rfqs/${rfqId}`)
      .set('Authorization', `Bearer ${supplierBToken}`)
      .expect(403);

    // ── 5. Supplier quotation lifecycle ──
    const quotation = await request(app.getHttpServer())
      .post(`/api/v1/seller/rfqs/${rfqId}/quotations`)
      .set('Authorization', `Bearer ${supplierAToken}`)
      .send({ unitPrice: 17.25, quantity: 100, message: 'Best price' })
      .expect(201);
    expect(quotation.body.status).toBe('PENDING');
    expect(quotation.body.totalPrice).toBe(1725);
    const quotationId = quotation.body.id as string;

    const afterQuote = await request(app.getHttpServer())
      .get(`/api/v1/buyer/rfqs/${rfqId}`)
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .expect(200);
    expect(afterQuote.body.status).toBe('QUOTED');
    expect(afterQuote.body.quotations).toHaveLength(1);

    // Duplicate pending quotation is rejected
    await request(app.getHttpServer())
      .post(`/api/v1/seller/rfqs/${rfqId}/quotations`)
      .set('Authorization', `Bearer ${supplierAToken}`)
      .send({ unitPrice: 16, quantity: 100 })
      .expect(409);

    // ── 6. Buyer decision + audit + withdrawal guard ──
    await request(app.getHttpServer())
      .patch(`/api/v1/buyer/quotations/${quotationId}/status`)
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .send({ status: 'WITHDRAWN' })
      .expect(400);

    const accepted = await request(app.getHttpServer())
      .patch(`/api/v1/buyer/quotations/${quotationId}/status`)
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .send({ status: 'ACCEPTED' })
      .expect(200);
    expect(accepted.body.status).toBe('ACCEPTED');

    const closedRfq = await request(app.getHttpServer())
      .get(`/api/v1/buyer/rfqs/${rfqId}`)
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .expect(200);
    expect(closedRfq.body.status).toBe('ACCEPTED');
    expect(auditLogs.some((log) => log.action === 'RFQ_QUOTATION_ACCEPTED')).toBe(true);

    // ── 7. Expired RFQs are closed on read ──
    const expiring = await request(app.getHttpServer())
      .post('/api/v1/buyer/rfqs')
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .send({ productId, quantity: 50, expiresInDays: 1 })
      .expect(201);
    rfqRequests.set(expiring.body.id, {
      ...rfqRequests.get(expiring.body.id)!,
      expiresAt: new Date(Date.now() - DAY_MS),
    });
    const expiredRead = await request(app.getHttpServer())
      .get(`/api/v1/buyer/rfqs/${expiring.body.id}`)
      .set('Authorization', `Bearer ${buyerOneToken}`)
      .expect(200);
    expect(expiredRead.body.status).toBe('EXPIRED');
  }, 30_000);
});
