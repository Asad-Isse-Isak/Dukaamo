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
  Prisma,
  RoleScope,
  UserAccountType,
  UserStatus,
  VerificationStatus,
} from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { hashPassword } from '../auth/crypto.util';
import { CartModule } from '../cart/cart.module';
import { CatalogModule } from '../catalog/catalog.module';
import { CorrelationIdMiddleware } from '../common/correlation-id.middleware';
import { AllExceptionsFilter } from '../common/http-exception.filter';
import { configureApp } from '../main';
import { OrdersModule } from '../orders/orders.module';
import { PlatformModule } from '../platform/platform.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from '../rbac/rbac.constants';
import { RbacModule } from '../rbac/rbac.module';
import { RedisModule } from '../redis/redis.module';
import { RedisService } from '../redis/redis.service';
import { PaymentsModule } from './payments.module';
import { signWaafipayPayload, waafipaySignaturePayload } from './waafipay.adapter';

const WEBHOOK_SECRET = 'test_waafipay_webhook_secret';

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

describe('Phase 15 — Payment Gateway Integrations (WaafiPay, escrow, reconciliation)', () => {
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
  let payments: Map<string, any>;
  let paymentAttempts: Map<string, any>;
  let paymentWebhookEvents: Map<string, any>;
  let ledgerAccounts: Map<string, any>;
  let ledgerTransactions: Map<string, any>;
  let ledgerEntries: Map<string, any>;
  let escrowRecords: Map<string, any>;
  let prismaMock: any;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long';
    process.env.MFA_ENCRYPTION_KEY = 'test_mfa_encrypt_key_at_least_32_chars_long';
    process.env.WAAFIPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    process.env.PAYMENT_ESCROW_ENABLED = 'true';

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
    payments = new Map();
    paymentAttempts = new Map();
    paymentWebhookEvents = new Map();
    ledgerAccounts = new Map();
    ledgerTransactions = new Map();
    ledgerEntries = new Map();
    escrowRecords = new Map();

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
      order: (row) => orders.get(row.orderId) ?? null,
      attempts: (row) =>
        Array.from(paymentAttempts.values())
          .filter((a) => a.paymentId === row.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      events: (row) => {
        if (payments.has(row.id)) {
          return Array.from(paymentWebhookEvents.values())
            .filter((e) => e.paymentId === row.id)
            .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
        }
        return Array.from(orderEvents.values())
          .filter((e) => e.orderId === row.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      },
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
        if (key === 'OR') {
          if (!(cond as Array<Record<string, any>>).some((c) => matchWhere(row, c))) return false;
          continue;
        }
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
      if (include.attempts) result.attempts = relationLoaders.attempts(row);
      if (include.order) result.order = relationLoaders.order(row);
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

    const paymentDelegate = Object.assign(
      makeDelegate(payments, {
        status: 'INITIATED',
        escrowStatus: 'NOT_HELD',
        refundedAmount: 0,
        currency: 'USD',
        provider: 'WAAFIPAY',
      }),
      {
        upsert: jest.fn(async ({ where, create, update }: any) => {
          const existing = where.orderId
            ? Array.from(payments.values()).find((r) => r.orderId === where.orderId)
            : payments.get(where.id);
          if (existing) {
            const next = { ...existing, ...update, updatedAt: new Date() };
            payments.set(existing.id, next);
            return { ...next };
          }
          const now = new Date();
          const row = {
            id: randomUUID(),
            status: 'INITIATED',
            escrowStatus: 'NOT_HELD',
            refundedAmount: 0,
            currency: 'USD',
            provider: 'WAAFIPAY',
            providerReference: null,
            providerTransactionId: null,
            payerReference: null,
            failureReason: null,
            metadata: null,
            initiatedByUserId: null,
            paidAt: null,
            failedAt: null,
            cancelledAt: null,
            escrowHeldAt: null,
            escrowReleasedAt: null,
            refundedAt: null,
            reconciledByUserId: null,
            reconciledAt: null,
            createdAt: now,
            updatedAt: now,
            ...create,
          };
          payments.set(row.id, row);
          return { ...row };
        }),
      },
    );

    const webhookEventDelegate = makeDelegate(paymentWebhookEvents, {
      processed: false,
      signatureValid: false,
      providerEventId: null,
      paymentId: null,
      processingResult: null,
      processedAt: null,
    });
    webhookEventDelegate.create = jest.fn(async ({ data }: any) => {
      const duplicate = Array.from(paymentWebhookEvents.values()).some(
        (r) => r.idempotencyKey === data.idempotencyKey,
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed on the fields: (`idempotency_key`)',
          { code: 'P2002', clientVersion: 'test' },
        );
      }
      const now = new Date();
      const row = {
        id: randomUUID(),
        processed: false,
        signatureValid: false,
        providerEventId: null,
        paymentId: null,
        processingResult: null,
        processedAt: null,
        receivedAt: now,
        ...data,
      };
      paymentWebhookEvents.set(row.id, row);
      return { ...row };
    });

    const ledgerAccountDelegate = makeDelegate(ledgerAccounts, {
      balance: 0,
      currency: 'USD',
      businessId: null,
      isActive: true,
    });

    const ledgerTransactionDelegate = makeDelegate(ledgerTransactions, {
      postedAt: new Date(),
      metadata: null,
      postedByUserId: null,
    });
    ledgerTransactionDelegate.create = jest.fn(async ({ data }: any) => {
      const duplicate = Array.from(ledgerTransactions.values()).some(
        (r) => r.idempotencyKey === data.idempotencyKey,
      );
      if (duplicate) {
        throw new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed on the fields: (`idempotency_key`)',
          { code: 'P2002', clientVersion: 'test' },
        );
      }
      const now = new Date();
      const row = {
        id: randomUUID(),
        postedAt: now,
        metadata: null,
        postedByUserId: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      ledgerTransactions.set(row.id, row);
      return { ...row };
    });

    const ledgerEntryDelegate = makeDelegate(ledgerEntries, {});

    const escrowRecordDelegate = Object.assign(
      makeDelegate(escrowRecords, {
        status: 'HELD',
        refundedAmount: 0,
        currency: 'USD',
        heldAt: new Date(),
        eligibleAt: null,
        settledAt: null,
        refundedAt: null,
        disputedAt: null,
        disputeReason: null,
      }),
      {
        update: jest.fn(async ({ where, data }: any) => {
          const row = where.id
            ? escrowRecords.get(where.id)
            : Array.from(escrowRecords.values()).find((r) => r.paymentId === where.paymentId);
          const next = { ...row, ...data, updatedAt: new Date() };
          escrowRecords.set(next.id, next);
          return { ...next };
        }),
      },
    );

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
      payment: paymentDelegate,
      paymentAttempt: makeDelegate(paymentAttempts, {
        status: 'PENDING',
        provider: 'WAAFIPAY',
        providerReference: null,
        errorCode: null,
        errorMessage: null,
        requestMetadata: null,
        responseMetadata: null,
      }),
      paymentWebhookEvent: webhookEventDelegate,
      ledgerAccount: ledgerAccountDelegate,
      ledgerTransaction: ledgerTransactionDelegate,
      ledgerEntry: ledgerEntryDelegate,
      escrowRecord: escrowRecordDelegate,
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
        PaymentsModule,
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

  async function placeOrder(buyerToken: string, productId: string, quantity: number): Promise<string> {
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId, channel: 'retail', quantity })
      .expect(201);
    const checkout = await request(app.getHttpServer())
      .post('/api/v1/orders/checkout')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({})
      .expect(201);
    return checkout.body.orders[0].id as string;
  }

  function signWebhook(body: {
    eventType: string;
    providerEventId?: string;
    providerReference?: string;
    amount?: number | string;
    currency?: string;
    status?: string;
  }): string {
    const payload = waafipaySignaturePayload({
      eventType: body.eventType,
      providerEventId: body.providerEventId ?? null,
      providerReference: body.providerReference ?? null,
      amount: body.amount === undefined ? null : body.amount,
      currency: body.currency ?? null,
      status: body.status ?? null,
    });
    return signWaafipayPayload(WEBHOOK_SECRET, payload);
  }

  it('settles a WaafiPay payment from a verified webhook, is idempotent, and blocks tampering', async () => {
    const bizA = randomUUID();
    const sellerA = await seedUser({
      email: 'seller-a@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizA,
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
    const financeAdminId = await seedUser({
      email: 'finance@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'FINANCE_ADMIN',
    });
    seedBusiness({ id: bizA, ownerUserId: sellerA, slug: 'supplier-a', eligible: true });
    const productA = seedProduct({ businessId: bizA, name: 'Rice 25kg', retailPrice: 20 });

    const buyerA = await loginMarketplace('buyer-a@dukaamo.so');
    const buyerB = await loginMarketplace('buyer-b@dukaamo.so');
    const adminToken = await mintPortalToken(financeAdminId, 'admin');
    const orderId = await placeOrder(buyerA, productA, 2);

    // ── Auth is required ──
    await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/initiate`)
      .send({})
      .expect(401);
    await request(app.getHttpServer()).get('/api/v1/admin/payments').expect(401);

    // ── Initiate: amount is server-authoritative (2 × 20 = 40) ──
    const initiated = await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/initiate`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ provider: 'WAAFIPAY', payerNumber: '+252611234567' })
      .expect(200);
    expect(initiated.body.provider).toBe('WAAFIPAY');
    expect(initiated.body.status).toBe('PENDING');
    expect(initiated.body.escrowStatus).toBe('NOT_HELD');
    expect(initiated.body.amount).toBe(40);
    expect(initiated.body.attempts).toHaveLength(1);
    const paymentId = initiated.body.id as string;

    // Order moves to PAYMENT_PROCESSING on a non-failed charge.
    const processing = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(processing.body.status).toBe('PAYMENT_PROCESSING');

    // ── Cross-buyer isolation ──
    await request(app.getHttpServer())
      .get(`/api/v1/payments/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerB}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/initiate`)
      .set('Authorization', `Bearer ${buyerB}`)
      .send({})
      .expect(403);

    // ── Webhook with an invalid signature is rejected and never settles ──
    const badWebhook = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/waafipay')
      .set('x-webhook-signature', 'deadbeef')
      .send({
        eventType: 'PAYMENT_SUCCEEDED',
        providerEventId: 'evt_bad',
        providerReference: paymentId,
        amount: 40,
        currency: 'USD',
        status: 'SUCCEEDED',
      })
      .expect(200);
    expect(badWebhook.body.processed).toBe(false);
    expect(badWebhook.body.result).toBe('SIGNATURE_INVALID');
    const stillPending = await request(app.getHttpServer())
      .get(`/api/v1/payments/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(stillPending.body.status).toBe('PENDING');

    // ── Webhook with an amount mismatch is rejected (financial tamper control) ──
    const mismatchBody = {
      eventType: 'PAYMENT_SUCCEEDED',
      providerEventId: 'evt_mismatch',
      providerReference: paymentId,
      amount: 999,
      currency: 'USD',
      status: 'SUCCEEDED',
    };
    const mismatch = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/waafipay')
      .set('x-webhook-signature', signWebhook(mismatchBody))
      .send(mismatchBody)
      .expect(200);
    expect(mismatch.body.result).toBe('AMOUNT_MISMATCH');

    // ── Verified webhook settles the payment, holds escrow and marks the order paid ──
    const successBody = {
      eventType: 'PAYMENT_SUCCEEDED',
      providerEventId: 'evt_ok',
      providerReference: paymentId,
      amount: 40,
      currency: 'USD',
      status: 'SUCCEEDED',
    };
    const settled = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/waafipay')
      .set('x-webhook-signature', signWebhook(successBody))
      .send(successBody)
      .expect(200);
    expect(settled.body.processed).toBe(true);
    expect(settled.body.result).toBe('ORDER_PAID');

    const paidPayment = await request(app.getHttpServer())
      .get(`/api/v1/payments/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(paidPayment.body.status).toBe('SUCCEEDED');
    expect(paidPayment.body.escrowStatus).toBe('HELD');

    const paidOrder = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(paidOrder.body.status).toBe('PAID');

    // ── Duplicate delivery is an idempotent no-op ──
    const duplicate = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/waafipay')
      .set('x-webhook-signature', signWebhook(successBody))
      .send(successBody)
      .expect(200);
    expect(duplicate.body.result).toBe('DUPLICATE_IGNORED');
    expect(duplicate.body.processed).toBe(true);
    const orderAfterDuplicate = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(orderAfterDuplicate.body.status).toBe('PAID');

    // ── Only admins can manage payments ──
    await request(app.getHttpServer())
      .get('/api/v1/admin/payments')
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${paymentId}/reconcile`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({ status: 'SUCCEEDED' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${paymentId}/refund`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({})
      .expect(403);

    const adminList = await request(app.getHttpServer())
      .get('/api/v1/admin/payments')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminList.body.items).toHaveLength(1);
    expect(adminList.body.items[0].id).toBe(paymentId);

    const adminDetail = await request(app.getHttpServer())
      .get(`/api/v1/admin/payments/${paymentId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminDetail.body.events.length).toBeGreaterThanOrEqual(1);

    // ── Admin releases escrow, then refunds and records audit entries ──
    const released = await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${paymentId}/release-escrow`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ note: 'Delivered' })
      .expect(200);
    expect(released.body.escrowStatus).toBe('RELEASED');

    const refunded = await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${paymentId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Customer complaint' })
      .expect(200);
    expect(refunded.body.status).toBe('REFUNDED');
    expect(refunded.body.refundedAmount).toBe(40);
    expect(refunded.body.escrowStatus).toBe('REFUNDED');

    const refundAudit = prismaMock.auditLog.create.mock.calls
      .map((call: any[]) => call[0].data)
      .find((d: any) => d.action === 'PAYMENT_REFUNDED');
    expect(refundAudit).toBeTruthy();
    expect(refundAudit.resource).toBe('payments');
    expect(refundAudit.resourceId).toBe(paymentId);

    // Refunding more than the captured amount is rejected.
    await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${paymentId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ amount: 1 })
      .expect(400);
  }, 30_000);

  it('lets admins reconcile an unsettled payment to SUCCEEDED and settles the order', async () => {
    const bizA = randomUUID();
    const sellerA = await seedUser({
      email: 'seller-a@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: bizA,
    });
    await seedUser({
      email: 'buyer-a@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });
    const financeAdminId = await seedUser({
      email: 'finance@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'FINANCE_ADMIN',
    });
    const supportAdminId = await seedUser({
      email: 'support@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'SUPPORT_ADMIN',
    });
    seedBusiness({ id: bizA, ownerUserId: sellerA, slug: 'supplier-a', eligible: true });
    const productA = seedProduct({ businessId: bizA, name: 'Rice 25kg', retailPrice: 20 });

    const buyerA = await loginMarketplace('buyer-a@dukaamo.so');
    const financeToken = await mintPortalToken(financeAdminId, 'admin');
    const supportToken = await mintPortalToken(supportAdminId, 'admin');
    const orderId = await placeOrder(buyerA, productA, 1);

    const initiated = await request(app.getHttpServer())
      .post(`/api/v1/payments/orders/${orderId}/initiate`)
      .set('Authorization', `Bearer ${buyerA}`)
      .send({})
      .expect(200);
    const paymentId = initiated.body.id as string;
    expect(initiated.body.status).toBe('PENDING');

    // A support admin lacks payment permissions.
    await request(app.getHttpServer())
      .get('/api/v1/admin/payments')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(403);

    // Finance admin reconciles the payment; the order is settled and audited.
    const reconciled = await request(app.getHttpServer())
      .post(`/api/v1/admin/payments/${paymentId}/reconcile`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ status: 'SUCCEEDED', note: 'Settlement matched from provider statement' })
      .expect(200);
    expect(reconciled.body.status).toBe('SUCCEEDED');
    expect(reconciled.body.escrowStatus).toBe('HELD');

    const order = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${buyerA}`)
      .expect(200);
    expect(order.body.status).toBe('PAID');

    const reconcileAudit = prismaMock.auditLog.create.mock.calls
      .map((call: any[]) => call[0].data)
      .find((d: any) => d.action === 'PAYMENT_RECONCILED');
    expect(reconcileAudit).toBeTruthy();
    expect(reconcileAudit.afterState.status).toBe('SUCCEEDED');
  }, 30_000);
});
