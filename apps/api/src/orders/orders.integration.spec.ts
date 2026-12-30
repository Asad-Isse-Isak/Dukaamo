import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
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
import { CartModule } from '../cart/cart.module';
import { OrdersModule } from './orders.module';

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

describe('Phase 14 — Checkout & Order Management Integration & Security (Supertest)', () => {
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
  let addresses: Map<string, any>;
  let orders: Map<string, any>;
  let orderItems: Map<string, any>;
  let orderEvents: Map<string, any>;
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
    addresses = new Map();
    orders = new Map();
    orderItems = new Map();
    orderEvents = new Map();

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
      buyer: (row) => users.get(row.buyerId) ?? null,
      variants: (row) => Array.from(productVariants.values()).filter((v) => v.productId === row.id),
      images: () => [],
      product: (row) => (row.productId ? loadProduct(products.get(row.productId)) : null),
      cart: (row) => Array.from(carts.values()).find((c) => c.id === row.cartId) ?? null,
      events: (row) =>
        Array.from(orderEvents.values())
          .filter((e) => e.orderId === row.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      items: (row) => {
        if (orders.has(row.id)) {
          return Array.from(orderItems.values())
            .filter((i) => i.orderId === row.id)
            .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        }
        return Array.from(cartItems.values())
          .filter((i) => i.cartId === row.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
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
      if (include.buyer) result.buyer = relationLoaders.buyer(row);
      if (include.variants) result.variants = relationLoaders.variants(row);
      if (include.images) result.images = relationLoaders.images(row);
      if (include.product) result.product = relationLoaders.product(row);
      if (include.items) result.items = relationLoaders.items(row);
      if (include.events) result.events = relationLoaders.events(row);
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

    const orderDelegate = {
      findMany: jest.fn(async ({ where, include }: any = {}) =>
        Array.from(orders.values())
          .filter((row) => matchWhere(row, where))
          .sort((a, b) => b.placedAt.getTime() - a.placedAt.getTime())
          .map((row) => valueOf(row, include)),
      ),
      count: jest.fn(
        async ({ where }: any = {}) =>
          Array.from(orders.values()).filter((r) => matchWhere(r, where)).length,
      ),
      findUnique: jest.fn(async ({ where, include }: any = {}) => {
        const row = orders.get(where.id);
        return row ? valueOf(row, include) : null;
      }),
      create: jest.fn(async ({ data }: any) => {
        const now = new Date();
        const { items, events, ...rest } = data;
        const row = {
          id: randomUUID(),
          status: 'PENDING_PAYMENT',
          currency: 'USD',
          discountTotal: 0,
          deliveryAddressId: null,
          deliveryAddressSnapshot: null,
          note: null,
          placedAt: now,
          createdAt: now,
          updatedAt: now,
          ...rest,
        };
        orders.set(row.id, row);
        for (const itemData of items?.create ?? []) {
          const itemId = randomUUID();
          orderItems.set(itemId, {
            id: itemId,
            orderId: row.id,
            bulkDiscountPercent: 0,
            currency: 'USD',
            createdAt: now,
            ...itemData,
          });
        }
        const eventList = events?.create
          ? Array.isArray(events.create)
            ? events.create
            : [events.create]
          : [];
        for (const eventData of eventList) {
          const eventId = randomUUID();
          orderEvents.set(eventId, { id: eventId, orderId: row.id, createdAt: now, ...eventData });
        }
        return { ...row };
      }),
      update: jest.fn(async ({ where, data }: any) => {
        const row = orders.get(where.id)!;
        const next = { ...row, ...data, updatedAt: new Date() };
        orders.set(where.id, next);
        return { ...next };
      }),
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
      address: makeDelegate(addresses, { countryCode: 'SO', isDefault: false }),
      order: orderDelegate,
      orderItem: makeDelegate(orderItems, {}),
      orderEvent: makeDelegate(orderEvents, {}),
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
        OrdersModule,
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

  async function mintPortalToken(userId: string, portal: 'marketplace' | 'admin'): Promise<string> {
    const sid = randomUUID();
    sessions.set(sid, {
      id: sid,
      userId,
      portal: portal === 'admin' ? AuthPortal.ADMIN : AuthPortal.MARKETPLACE,
      familyId: randomUUID(),
      refreshTokenHash: 'hash',
      previousTokenHash: null,
      deviceName: null,
      clientApp: null,
      ipAddress: null,
      userAgent: null,
      lastUsedAt: null,
      expiresAt: new Date(Date.now() + 3_600_000),
      revokedAt: null,
      revokeReason: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const jwt = app.get(JwtService);
    return jwt.sign(
      {
        sub: userId,
        sid,
        portal,
        accountType: users.get(userId).accountType,
        typ: 'access',
      },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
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
      status: 'PUBLISHED',
      currency: 'USD',
      supportsRetail: true,
      supportsWholesale: false,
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

  function seedAddress(userId: string): string {
    const id = randomUUID();
    addresses.set(id, {
      id,
      userId,
      label: 'Home',
      recipientName: 'Amina Buyer',
      phone: '+252611234567',
      countryCode: 'SO',
      region: 'Banadir',
      city: 'Mogadishu',
      district: 'Hodan',
      streetAddress: 'Maka Al Mukarama Rd 12',
      landmark: 'Near the mosque',
      postalCode: null,
      isDefault: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    return id;
  }

  it('checks out a cart into seller-grouped orders with server-authoritative totals and snapshots', async () => {
    const bizA = randomUUID();
    const bizB = randomUUID();
    const sellerA = await seedUser({
      email: 'seller-a@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizA,
    });
    const sellerB = await seedUser({
      email: 'seller-b@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizB,
    });
    const buyerAId = await seedUser({
      email: 'buyer-a@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    await seedUser({
      email: 'buyer-b@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    seedBusiness({ id: bizA, ownerUserId: sellerA, slug: 'supplier-a', eligible: true });
    seedBusiness({ id: bizB, ownerUserId: sellerB, slug: 'supplier-b', eligible: true });

    const productA = seedProduct({ businessId: bizA, name: 'Rice 25kg', retailPrice: 10 });
    const productB = seedProduct({ businessId: bizB, name: 'Cooking Oil 20L', retailPrice: 25 });

    const buyerA = await loginMarketplace('buyer-a@dukaamo.so');
    const buyerB = await loginMarketplace('buyer-b@dukaamo.so');
    const addressId = seedAddress(buyerAId);

    // ── Auth required ──
    await request(app.getHttpServer()).post('/api/v1/orders/checkout').send({}).expect(401);
    await request(app.getHttpServer()).get('/api/v1/orders').expect(401);

    // ── Empty cart cannot be checked out ──
    await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({})
      .expect(400);

    // ── Populate cart across two sellers ──
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId: productA, channel: 'retail', quantity: 2 })
      .expect(201);
    const cart = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ productId: productB, channel: 'retail', quantity: 3 })
      .expect(201);
    expect(cart.body.subtotal).toBe(95);

    // ── Checkout splits by seller ──
    const checkout = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ deliveryAddressId: addressId, note: 'Call on arrival' })
      .expect(201);
    expect(checkout.body.orders).toHaveLength(2);
    const orderForA = checkout.body.orders.find((o: any) => o.businessId === bizA);
    const orderForB = checkout.body.orders.find((o: any) => o.businessId === bizB);
    expect(orderForA.status).toBe('PENDING_PAYMENT');
    expect(orderForA.totalAmount).toBe(20);
    expect(orderForA.itemCount).toBe(2);
    expect(orderForB.totalAmount).toBe(75);
    expect(orderForB.itemCount).toBe(3);
    expect(orderForA.deliveryAddress.recipientName).toBe('Amina Buyer');
    expect(orderForA.note).toBe('Call on arrival');
    // Initial lifecycle event recorded
    expect(orderForA.events).toHaveLength(1);
    expect(orderForA.events[0].toStatus).toBe('PENDING_PAYMENT');
    expect(orderForA.events[0].fromStatus).toBeNull();

    // ── Cart is emptied after checkout ──
    const emptied = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(emptied.body.totalItemCount).toBe(0);

    // ── Snapshots survive catalog price changes ──
    products.set(productA, { ...products.get(productA)!, retailPrice: 999 });
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderForA.id}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(detail.body.items).toHaveLength(1);
    expect(detail.body.items[0].productName).toBe('Rice 25kg');
    expect(detail.body.items[0].unitPrice).toBe(10);
    expect(detail.body.items[0].lineTotal).toBe(20);

    // ── Listing & cross-buyer isolation ──
    const list = await request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(list.body.items).toHaveLength(2);
    expect(list.body.meta.total).toBe(2);

    await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderForA.id}`)
      .set('Authorization', `Bearer ${buyerB}`)
      .expect(403);

    // ── Buyer cancellation (pre-fulfillment) ──
    const cancelled = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderForB.id}/cancel`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ reason: 'Changed my mind' })
      .expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect(cancelled.body.events).toHaveLength(2);
    expect(cancelled.body.events[1].fromStatus).toBe('PENDING_PAYMENT');
    expect(cancelled.body.events[1].toStatus).toBe('CANCELLED');

    // Double-cancel is rejected
    const doubleCancel = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderForB.id}/cancel`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({})
      .expect(400);
    expect(doubleCancel.body.code).toBe('INVALID_ORDER_TRANSITION');

    // Buyer cannot confirm delivery before shipping
    const premature = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderForA.id}/confirm-delivery`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(400);
    expect(premature.body.code).toBe('INVALID_ORDER_TRANSITION');
  }, 30_000);

  it('enforces seller fulfillment scoping, allowed transitions, admin intervention and audit logging', async () => {
    const bizA = randomUUID();
    const bizB = randomUUID();
    const sellerA = await seedUser({
      email: 'seller-a@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizA,
    });
    const sellerB = await seedUser({
      email: 'seller-b@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizB,
    });
    await seedUser({
      email: 'buyer-a@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    const opsAdminId = await seedUser({
      email: 'ops@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'OPS_ADMIN',
    });
    seedBusiness({ id: bizA, ownerUserId: sellerA, slug: 'supplier-a', eligible: true });
    seedBusiness({ id: bizB, ownerUserId: sellerB, slug: 'supplier-b', eligible: true });
    const productA = seedProduct({ businessId: bizA, name: 'Rice 25kg', retailPrice: 10 });

    const buyerA = await loginMarketplace('buyer-a@dukaamo.so');
    const buyerAToken = buyerA;
    const sellerAToken = await loginMarketplace('seller-a@dukaamo.so');
    const sellerBToken = await loginMarketplace('seller-b@dukaamo.so');
    const adminToken = await mintPortalToken(opsAdminId, 'admin');

    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ productId: productA, channel: 'retail', quantity: 4 })
      .expect(201);
    const checkout = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({})
      .expect(201);
    const orderId = checkout.body.orders[0].id as string;

    // ── Bearer/session portal scoping ──
    await request(app.getHttpServer()).get('/api/v1/seller/orders').expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/orders').expect(401);
    await request(app.getHttpServer())
      .get('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .expect(403);

    // ── Seller business scoping ──
    const sellerBList = await request(app.getHttpServer())
      .get('/api/v1/seller/orders')
      .set('Authorization', `Bearer ${sellerBToken}`)
      .expect(200);
    expect(sellerBList.body.items).toHaveLength(0);
    await request(app.getHttpServer())
      .get(`/api/v1/seller/orders/${orderId}`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/seller/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${sellerBToken}`)
      .send({ status: 'PROCESSING' })
      .expect(403);

    const sellerAList = await request(app.getHttpServer())
      .get('/api/v1/seller/orders')
      .set('Authorization', `Bearer ${sellerAToken}`)
      .expect(200);
    expect(sellerAList.body.items).toHaveLength(1);

    // Seller cannot jump straight to a fulfillment status before payment is settled
    const tooEarly = await request(app.getHttpServer())
      .patch(`/api/v1/seller/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ status: 'SHIPPED' })
      .expect(400);
    expect(tooEarly.body.code).toBe('INVALID_ORDER_TRANSITION');

    // Seller cannot move an order into a non-fulfillment status
    const notAllowed = await request(app.getHttpServer())
      .patch(`/api/v1/seller/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${sellerAToken}`)
      .send({ status: 'PAID' })
      .expect(400);
    expect(notAllowed.body.code).toBe('INVALID_ORDER_TRANSITION');

    // ── Admin intervention records an audit log entry ──
    const adminList = await request(app.getHttpServer())
      .get('/api/v1/admin/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminList.body.items).toHaveLength(1);
    expect(prismaMock.auditLog.create).not.toHaveBeenCalled();

    const paid = await request(app.getHttpServer())
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PAID', note: 'Payment reconciled manually' })
      .expect(200);
    expect(paid.body.status).toBe('PAID');
    expect(prismaMock.auditLog.create).toHaveBeenCalled();
    const auditPayload = prismaMock.auditLog.create.mock.calls.at(-1)![0].data;
    expect(auditPayload.action).toBe('ORDER_STATUS_CHANGED');
    expect(auditPayload.resource).toBe('orders');
    expect(auditPayload.resourceId).toBe(orderId);
    expect(auditPayload.afterState.status).toBe('PAID');

    // Admin cannot make an illegal transition either
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PENDING_PAYMENT' })
      .expect(400);

    // ── Seller fulfillment progression ──
    for (const status of ['CONFIRMED', 'PROCESSING', 'READY_FOR_DELIVERY', 'SHIPPED']) {
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/seller/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${sellerAToken}`)
        .send({ status })
        .expect(200);
      expect(res.body.status).toBe(status);
    }

    // ── Buyer confirms delivery and completion ──
    const delivered = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/confirm-delivery`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .expect(200);
    expect(delivered.body.status).toBe('DELIVERED');
    const completed = await request(app.getHttpServer())
      .post(`/api/v1/orders/${orderId}/confirm-delivery`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .expect(200);
    expect(completed.body.status).toBe('COMPLETED');
    expect(completed.body.events.length).toBeGreaterThanOrEqual(7);

    // ── Admin refund path ──
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REFUND_PENDING' })
      .expect(200);
    const refunded = await request(app.getHttpServer())
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'REFUNDED' })
      .expect(200);
    expect(refunded.body.status).toBe('REFUNDED');
  }, 30_000);
});
