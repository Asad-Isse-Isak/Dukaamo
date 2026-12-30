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
import { CartModule } from './cart.module';
import { WishlistModule } from '../wishlist/wishlist.module';

function matchCondition(value: unknown, cond: unknown): boolean {
  if (cond === null || cond === undefined) return value === cond;
  if (Array.isArray(cond)) return cond.includes(value);
  if (typeof cond === 'object') {
    const c = cond as Record<string, unknown>;
    if ('equals' in c) return value === c.equals;
    if ('in' in c) return (c.in as unknown[]).includes(value);
    if ('notIn' in c) return !(c.notIn as unknown[]).includes(value);
    if ('not' in c) return !matchCondition(value, c.not);
  }
  return value === cond;
}

describe('Phase 13 — Wishlist & Cart Integration & Security (Supertest)', () => {
  let app: INestApplication;
  let users: Map<string, any>;
  let sessions: Map<string, any>;
  let roles: Map<string, any>;
  let permissions: Map<string, any>;
  let rolePermissions: Array<{ roleId: string; permissionId: string }>;
  let userRoles: Array<{ id: string; userId: string; roleId: string; businessId: string | null }>;
  let businesses: Map<string, any>;
  let products: Map<string, any>;
  let productVariants: Map<string, any>;
  let carts: Map<string, any>;
  let cartItems: Map<string, any>;
  let wishlists: Map<string, any>;
  let wishlistItems: Map<string, any>;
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
    products = new Map();
    productVariants = new Map();
    carts = new Map();
    cartItems = new Map();
    wishlists = new Map();
    wishlistItems = new Map();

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

    const loadProduct = (row: Record<string, any>): Record<string, any> => ({
      ...row,
      images: [],
      variants: Array.from(productVariants.values()).filter((v) => v.productId === row.id),
      business: businesses.get(row.businessId) ?? null,
    });

    const relationLoaders: Record<string, (row: Record<string, any>) => unknown> = {
      business: (row) => businesses.get(row.businessId) ?? null,
      variants: (row) => Array.from(productVariants.values()).filter((v) => v.productId === row.id),
      images: () => [],
      product: (row) => (row.productId ? loadProduct(products.get(row.productId)) : null),
      cart: (row) => Array.from(carts.values()).find((c) => c.id === row.cartId) ?? null,
      wishlist: (row) =>
        Array.from(wishlists.values()).find((w) => w.id === row.wishlistId) ?? null,
      items: (row) => {
        if (carts.has(row.id)) {
          return Array.from(cartItems.values())
            .filter((i) => i.cartId === row.id)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
            .map((i) => ({ ...i, product: loadProduct(products.get(i.productId)) }));
        }
        return Array.from(wishlistItems.values())
          .filter((i) => i.wishlistId === row.id)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .map((i) => ({ ...i, product: loadProduct(products.get(i.productId)) }));
      },
    };

    const matchWhere = (
      row: Record<string, any>,
      where: Record<string, any> | undefined,
    ): boolean => {
      if (!where) return true;
      for (const [key, cond] of Object.entries(where)) {
        if (relationLoaders[key]) {
          const rel = relationLoaders[key](row);
          if (Array.isArray(rel)) {
            if (!rel.some((r) => matchWhere(r as Record<string, any>, cond as never))) return false;
          } else if (!rel || !matchWhere(rel as Record<string, any>, cond as never)) {
            return false;
          }
          continue;
        }
        if (!matchCondition(row[key], cond)) return false;
      }
      return true;
    };

    const valueOf = (row: Record<string, any>, include: any): Record<string, any> => {
      if (!include) return { ...row };
      const result: Record<string, any> = { ...row };
      if (include.business) result.business = relationLoaders.business(row);
      if (include.variants) result.variants = relationLoaders.variants(row);
      if (include.images) result.images = relationLoaders.images(row);
      if (include.product) result.product = relationLoaders.product(row);
      if (include.items) result.items = relationLoaders.items(row);
      return result;
    };

    const makeDelegate = (store: Map<string, any>, defaults: Record<string, unknown> = {}) => ({
      findMany: jest.fn(async ({ where, include }: any = {}) =>
        Array.from(store.values())
          .filter((row) => matchWhere(row, where))
          .map((row) => valueOf(row, include)),
      ),
      count: jest.fn(
        async ({ where }: any = {}) =>
          Array.from(store.values()).filter((r) => matchWhere(r, where)).length,
      ),
      findUnique: jest.fn(async ({ where, include }: any = {}) => {
        const simple = Object.entries(where).every(([, v]) => typeof v !== 'object');
        const row = simple
          ? Array.from(store.values()).find((r) =>
              Object.entries(where).every(([k, v]) => r[k] === v),
            )
          : Array.from(store.values()).find((r) => matchWhere(r, where));
        return row ? valueOf(row, include) : null;
      }),
      findFirst: jest.fn(async ({ where, include }: any = {}) => {
        const row = Array.from(store.values()).find((r) => matchWhere(r, where));
        return row ? valueOf(row, include) : null;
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
      delete: jest.fn(async ({ where }: any) => {
        const row = store.get(where.id);
        store.delete(where.id);
        return row;
      }),
      deleteMany: jest.fn(async ({ where }: any = {}) => {
        let count = 0;
        for (const [id, row] of Array.from(store.entries())) {
          if (matchWhere(row, where)) {
            store.delete(id);
            count += 1;
          }
        }
        return { count };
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
      auditLog: { create: jest.fn(async ({ data }: any) => ({ id: randomUUID(), ...data })) },
      platformSetting: { findMany: jest.fn().mockResolvedValue([]) },
      featureFlag: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      business: makeDelegate(businesses, { approvedAt: null }),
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
      cart: makeDelegate(carts, { currency: 'USD' }),
      cartItem: makeDelegate(cartItems, { channel: 'RETAIL', quantity: 1 }),
      wishlist: makeDelegate(wishlists, {}),
      wishlistItem: makeDelegate(wishlistItems, {}),
    };

    const redisMock = {
      ping: jest.fn().mockResolvedValue('up'),
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 400 }]),
        PrismaModule,
        RedisModule,
        RbacModule,
        AuthModule,
        CatalogModule,
        PlatformModule,
        CartModule,
        WishlistModule,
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

  function seedBusiness(opts: { id: string; ownerUserId: string; slug: string; eligible: boolean }) {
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
      city: 'Mogadishu',
      contactPhone: '+252615000000',
      contactEmail: `${opts.slug}@dukaamo.so`,
      approvedAt: opts.eligible ? new Date() : null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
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

  it('recomputes cart totals server-side, enforces MOQ/stock, and isolates carts per user', async () => {
    const bizId = randomUUID();
    const sellerId = await seedUser({
      email: 'supplier@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizId,
    });
    await seedUser({
      email: 'buyer-a@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    await seedUser({
      email: 'buyer-b@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    seedBusiness({ id: bizId, ownerUserId: sellerId, slug: 'supplier', eligible: true });

    const productId = seedProduct({
      businessId: bizId,
      name: 'Basmati Rice 25kg',
      retailPrice: 24.99,
      wholesalePrice: 21.5,
      wholesaleMinQty: 10,
      stockQty: 500,
      pricingTiers: [
        { minQty: 10, maxQty: 49, unitPrice: 20 },
        { minQty: 50, maxQty: null, unitPrice: 18 },
      ],
    });
    const wholesaleOnlyId = seedProduct({
      businessId: bizId,
      name: 'Wholesale Only Flour',
      retailPrice: null,
      wholesalePrice: 30,
      wholesaleMinQty: 5,
      supportsRetail: false,
    });
    const draftProductId = seedProduct({
      businessId: bizId,
      name: 'Draft Item',
      status: 'DRAFT',
      retailPrice: 5,
      wholesalePrice: 4,
      wholesaleMinQty: 10,
    });

    const buyerA = await loginMarketplace('buyer-a@dukaamo.so');
    const buyerB = await loginMarketplace('buyer-b@dukaamo.so');
    const supplier = await loginMarketplace('supplier@dukaamo.so');

    // ── 1. Cart requires authentication ──
    await request(app.getHttpServer()).get('/api/v1/cart').expect(401);

    // Empty cart returns a safe zero-state
    const empty = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(empty.body.totalItemCount).toBe(0);
    expect(empty.body.subtotal).toBe(0);
    expect(empty.body.groups).toHaveLength(0);

    // ── 2. Retail line is priced from the trusted product record ──
    const retailAdd = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId, channel: 'retail', quantity: 2 })
      .expect(201);
    expect(retailAdd.body.subtotal).toBe(49.98);
    expect(retailAdd.body.groups).toHaveLength(1);
    expect(retailAdd.body.groups[0].businessId).toBe(bizId);
    expect(retailAdd.body.groups[0].items[0].unitPrice).toBe(24.99);
    const retailItemId = retailAdd.body.groups[0].items[0].id as string;

    // ── 3. Wholesale below MOQ is rejected and never persisted ──
    const belowMoq = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId, channel: 'wholesale', quantity: 5 })
      .expect(400);
    expect(belowMoq.body.code).toBe('MOQ_NOT_MET');

    // ── 4. Wholesale at/above MOQ applies the server tier price ──
    const wholesaleAdd = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId, channel: 'wholesale', quantity: 20 })
      .expect(201);
    const wholesaleLine = wholesaleAdd.body.groups[0].items.find(
      (i: any) => i.channel === 'wholesale',
    );
    expect(wholesaleLine.unitPrice).toBe(20);
    expect(wholesaleLine.subtotal).toBe(400);
    // retail + wholesale now total 449.98
    expect(wholesaleAdd.body.subtotal).toBe(449.98);

    // ── 5. Channel support + publication gating ──
    const channelBlocked = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId: wholesaleOnlyId, channel: 'retail', quantity: 5 })
      .expect(400);
    expect(channelBlocked.body.code).toBe('CHANNEL_NOT_SUPPORTED');

    // Wholesale-only product defaults to the wholesale channel
    const wholesaleOnlyAdd = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId: wholesaleOnlyId, quantity: 5 })
      .expect(201);
    const flourLine = wholesaleOnlyAdd.body.groups[0].items.find(
      (i: any) => i.productId === wholesaleOnlyId,
    );
    expect(flourLine.channel).toBe('wholesale');
    expect(flourLine.unitPrice).toBe(30);

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId: draftProductId, quantity: 1 })
      .expect(404);

    // ── 6. Quantity update is re-validated server-side ──
    const badUpdate = await request(app.getHttpServer())
      .patch(`/api/v1/cart/items/${wholesaleLine.id}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ quantity: 3 })
      .expect(400);
    expect(badUpdate.body.code).toBe('MOQ_NOT_MET');

    const goodUpdate = await request(app.getHttpServer())
      .patch(`/api/v1/cart/items/${retailItemId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ quantity: 4 })
      .expect(200);
    const updatedRetail = goodUpdate.body.groups[0].items.find((i: any) => i.id === retailItemId);
    expect(updatedRetail.quantity).toBe(4);
    expect(updatedRetail.subtotal).toBe(99.96);

    // ── 7. Cross-user isolation (ownership scope) ──
    await request(app.getHttpServer())
      .patch(`/api/v1/cart/items/${retailItemId}`)
      .set('Authorization', `Bearer ${buyerB}`)
      .send({ quantity: 1 })
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/api/v1/cart/items/${retailItemId}`)
      .set('Authorization', `Bearer ${buyerB}`)
      .expect(404);
    const buyerBCart = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${buyerB}`)
      .expect(200);
    expect(buyerBCart.body.totalItemCount).toBe(0);

    // ── 8. Unpublishing a product surfaces an issue instead of a stale price ──
    products.set(productId, { ...products.get(productId)!, status: 'DRAFT' });
    const withIssue = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(withIssue.body.hasIssues).toBe(true);
    const unavailableLine = withIssue.body.groups[0].items.find((i: any) => i.productId === productId);
    expect(unavailableLine.issue).toBe('PRODUCT_UNAVAILABLE');
    expect(unavailableLine.subtotal).toBe(0);
    products.set(productId, { ...products.get(productId)!, status: 'PUBLISHED' });

    // ── 9. Remove + clear ──
    await request(app.getHttpServer())
      .delete(`/api/v1/cart/items/${retailItemId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    const cleared = await request(app.getHttpServer())
      .delete('/api/v1/cart')
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(cleared.body.totalItemCount).toBe(0);

    // Sellers can also manage their own cart (shared customer experience)
    await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${supplier}`)
      .expect(200);
  }, 30_000);

  it('manages a per-user wishlist idempotently with published-product gating', async () => {
    const bizId = randomUUID();
    seedBusiness({ id: bizId, ownerUserId: randomUUID(), slug: 'supplier', eligible: true });
    await seedUser({
      email: 'buyer-a@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    await seedUser({
      email: 'buyer-b@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    const productId = seedProduct({
      businessId: bizId,
      name: 'Saved Item',
      retailPrice: 12.5,
      wholesalePrice: 10,
      wholesaleMinQty: 5,
    });
    const draftProductId = seedProduct({
      businessId: bizId,
      name: 'Draft Saved Item',
      status: 'DRAFT',
      retailPrice: 3,
    });

    const buyerA = await loginMarketplace('buyer-a@dukaamo.so');
    const buyerB = await loginMarketplace('buyer-b@dukaamo.so');

    await request(app.getHttpServer()).get('/api/v1/wishlist').expect(401);

    const added = await request(app.getHttpServer())
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId })
      .expect(201);
    expect(added.body.itemCount).toBe(1);
    expect(added.body.items[0].productId).toBe(productId);
    expect(added.body.items[0].inStock).toBe(true);
    const wishlistItemId = added.body.items[0].id as string;

    // Idempotent: adding the same product again does not duplicate
    const again = await request(app.getHttpServer())
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId })
      .expect(201);
    expect(again.body.itemCount).toBe(1);

    await request(app.getHttpServer())
      .post('/api/v1/wishlist/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId: draftProductId })
      .expect(404);

    // Cross-user isolation
    await request(app.getHttpServer())
      .delete(`/api/v1/wishlist/items/${wishlistItemId}`)
      .set('Authorization', `Bearer ${buyerB}`)
      .expect(404);

    const removed = await request(app.getHttpServer())
      .delete(`/api/v1/wishlist/items/${wishlistItemId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(removed.body.itemCount).toBe(0);
  }, 30_000);
});
