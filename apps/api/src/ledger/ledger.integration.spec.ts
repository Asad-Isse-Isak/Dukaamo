import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  AuthPortal,
  LedgerEntryDirection,
  LedgerReferenceType,
  Prisma,
  RoleScope,
  UserAccountType,
  UserStatus,
} from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { hashPassword } from '../auth/crypto.util';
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
import { LedgerModule } from './ledger.module';
import { LEDGER_ACCOUNT_CODES, LedgerService, sellerPayableAccountCode } from './ledger.service';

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

type EscrowInput = {
  paymentId: string;
  orderId: string;
  businessId: string;
  buyerId: string;
  amount: number;
  currency: string;
};

describe('Phase 16 — Escrow Accounting and Ledger (double-entry, settlement eligibility)', () => {
  let app: INestApplication;
  let users: Map<string, any>;
  let sessions: Map<string, any>;
  let roles: Map<string, any>;
  let permissions: Map<string, any>;
  let rolePermissions: Array<{ roleId: string; permissionId: string }>;
  let userRoles: Array<{ id: string; userId: string; roleId: string; businessId: string | null }>;
  let orders: Map<string, any>;
  let ledgerAccounts: Map<string, any>;
  let ledgerTransactions: Map<string, any>;
  let ledgerEntries: Map<string, any>;
  let escrowRecords: Map<string, any>;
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
    orders = new Map();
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
        if (!matchCondition(row[key], cond)) return false;
      }
      return true;
    };

    const makeDelegate = (store: Map<string, any>, defaults: Record<string, unknown> = {}) => ({
      findMany: jest.fn(async ({ where }: any = {}) =>
        Array.from(store.values()).filter((row) => matchWhere(row, where)),
      ),
      count: jest.fn(
        async ({ where }: any = {}) =>
          Array.from(store.values()).filter((r) => matchWhere(r, where)).length,
      ),
      findUnique: jest.fn(async ({ where }: any = {}) => {
        const simple = Object.entries(where).every(([, v]) => typeof v !== 'object');
        const row = simple
          ? Array.from(store.values()).find((r) =>
              Object.entries(where).every(([k, v]) => r[k] === v),
            )
          : Array.from(store.values()).find((r) => matchWhere(r, where));
        return row ? { ...row } : null;
      }),
      findFirst: jest.fn(async ({ where }: any = {}) => {
        const row = Array.from(store.values()).find((r) => matchWhere(r, where));
        return row ? { ...row } : null;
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

    const ledgerAccountDelegate = makeDelegate(ledgerAccounts, {
      balance: 0,
      currency: 'USD',
      businessId: null,
      isActive: true,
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

    const orderDelegate = {
      findMany: jest.fn(async ({ where }: any = {}) =>
        Array.from(orders.values()).filter((row) => matchWhere(row, where)),
      ),
      count: jest.fn(
        async ({ where }: any = {}) =>
          Array.from(orders.values()).filter((r) => matchWhere(r, where)).length,
      ),
      findUnique: jest.fn(async ({ where }: any = {}) => orders.get(where.id) ?? null),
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
      order: orderDelegate,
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
        PlatformModule,
        LedgerModule,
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

  function seedOrder(opts: { id: string; status: string; businessId: string; buyerId: string }) {
    orders.set(opts.id, {
      id: opts.id,
      orderNumber: `DK-${opts.id.slice(0, 8).toUpperCase()}`,
      status: opts.status,
      businessId: opts.businessId,
      buyerId: opts.buyerId,
      totalAmount: 40,
      currency: 'USD',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }

  function escrowInput(overrides: Partial<EscrowInput> = {}): EscrowInput {
    return {
      paymentId: randomUUID(),
      orderId: randomUUID(),
      businessId: randomUUID(),
      buyerId: randomUUID(),
      amount: 40,
      currency: 'USD',
      ...overrides,
    };
  }

  function accountsByCode(): Map<string, any> {
    return new Map(Array.from(ledgerAccounts.values()).map((a) => [a.code, a]));
  }

  function escrowRecordFor(paymentId: string): any {
    return Array.from(escrowRecords.values()).find((r) => r.paymentId === paymentId);
  }

  it('posts balanced journals, enforces the balance invariant, is idempotent and immutable', async () => {
    const ledger = app.get(LedgerService);

    // Fewer than two lines is rejected outright.
    await expect(
      ledger.postJournal({
        referenceType: LedgerReferenceType.ADJUSTMENT,
        referenceId: 'ref-small',
        idempotencyKey: 'journal:small',
        description: 'too small',
        currency: 'USD',
        lines: [
          { code: LEDGER_ACCOUNT_CODES.CLEARING, direction: LedgerEntryDirection.DEBIT, amount: 5 },
        ],
      }),
    ).rejects.toMatchObject({ response: { code: 'LEDGER_JOURNAL_TOO_SMALL' } });

    // Debits must equal credits.
    await expect(
      ledger.postJournal({
        referenceType: LedgerReferenceType.ADJUSTMENT,
        referenceId: 'ref-unbalanced',
        idempotencyKey: 'journal:unbalanced',
        description: 'unbalanced',
        currency: 'USD',
        lines: [
          { code: LEDGER_ACCOUNT_CODES.CLEARING, direction: LedgerEntryDirection.DEBIT, amount: 10 },
          {
            code: LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY,
            direction: LedgerEntryDirection.CREDIT,
            amount: 5,
          },
        ],
      }),
    ).rejects.toMatchObject({ response: { code: 'LEDGER_UNBALANCED' } });

    const balanced = {
      referenceType: LedgerReferenceType.ADJUSTMENT,
      referenceId: 'ref-ok',
      idempotencyKey: 'journal:ok',
      description: 'balanced adjustment',
      currency: 'USD',
      lines: [
        { code: LEDGER_ACCOUNT_CODES.CLEARING, direction: LedgerEntryDirection.DEBIT, amount: 12.5 },
        {
          code: LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY,
          direction: LedgerEntryDirection.CREDIT,
          amount: 12.5,
        },
      ],
    };
    const first = await ledger.postJournal(balanced);
    expect(first.created).toBe(true);

    // Replaying the same idempotency key is a no-op.
    const second = await ledger.postJournal(balanced);
    expect(second.created).toBe(false);
    expect(second.transactionId).toBe(first.transactionId);
    expect(ledgerTransactions.size).toBe(1);

    // Every stored journal stays balanced.
    const entries = Array.from(ledgerEntries.values());
    const debit = entries
      .filter((e) => e.direction === LedgerEntryDirection.DEBIT)
      .reduce((sum, e) => sum + Number(e.amount), 0);
    const credit = entries
      .filter((e) => e.direction === LedgerEntryDirection.CREDIT)
      .reduce((sum, e) => sum + Number(e.amount), 0);
    expect(debit).toBe(12.5);
    expect(credit).toBe(12.5);

    // Journals are append-only: history is never mutated.
    expect(prismaMock.ledgerTransaction.update).not.toHaveBeenCalled();

    // Balances follow the signed net-credit convention (CREDIT +, DEBIT −):
    // the debit-normal clearing account moves negative, the liability positive.
    const clearing = accountsByCode().get(LEDGER_ACCOUNT_CODES.CLEARING);
    const escrow = accountsByCode().get(LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY);
    expect(clearing.balance).toBe(-12.5);
    expect(escrow.balance).toBe(12.5);
  });

  it('captures escrow as a liability and settles it into the seller payable account', async () => {
    const ledger = app.get(LedgerService);
    const input = escrowInput();

    await ledger.recordEscrowHold(input);

    let accounts = accountsByCode();
    expect(accounts.get(LEDGER_ACCOUNT_CODES.CLEARING).balance).toBe(-40);
    expect(accounts.get(LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY).balance).toBe(40);
    expect(escrowRecordFor(input.paymentId).status).toBe('HELD');

    await ledger.recordEscrowRelease(input);

    accounts = accountsByCode();
    expect(accounts.get(LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY).balance).toBe(0);
    expect(accounts.get(sellerPayableAccountCode(input.businessId)).balance).toBe(40);
    expect(escrowRecordFor(input.paymentId).status).toBe('SETTLED');
    expect(ledgerTransactions.size).toBe(2);
  });

  it('refunds a settled escrow out of the seller payable account', async () => {
    const ledger = app.get(LedgerService);
    const input = escrowInput();

    await ledger.recordEscrowHold(input);
    await ledger.recordEscrowRelease(input);
    await ledger.recordEscrowRefund({
      ...input,
      refundAmount: 40,
      totalRefunded: 40,
      fullyRefunded: true,
    });

    const accounts = accountsByCode();
    expect(accounts.get(sellerPayableAccountCode(input.businessId)).balance).toBe(0);
    expect(accounts.get(LEDGER_ACCOUNT_CODES.REFUNDS).balance).toBe(40);
    expect(escrowRecordFor(input.paymentId).status).toBe('REFUNDED');
  });

  it('blocks settlement release while the escrow is under dispute', async () => {
    const ledger = app.get(LedgerService);
    const input = escrowInput();
    const actorId = await seedUser({
      email: 'finance@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'FINANCE_ADMIN',
    });

    await ledger.recordEscrowHold(input);
    const disputed = await ledger.flagDispute(input.paymentId, 'Buyer opened a dispute', {
      id: actorId,
      role: 'ADMIN',
    });
    expect(disputed.status).toBe('DISPUTED');

    await expect(ledger.assertEscrowReleasable(input.paymentId)).rejects.toMatchObject({
      response: { code: 'ESCROW_DISPUTED' },
    });

    const audit = prismaMock.auditLog.create.mock.calls
      .map((call: any[]) => call[0].data)
      .find((d: any) => d.action === 'ESCROW_DISPUTE_FLAGGED');
    expect(audit).toBeTruthy();
    expect(audit.resource).toBe('escrow');
  });

  it('promotes held escrow to eligible once the order is COMPLETED', async () => {
    const ledger = app.get(LedgerService);
    const input = escrowInput();
    seedOrder({
      id: input.orderId,
      status: 'PAID',
      businessId: input.businessId,
      buyerId: input.buyerId,
    });
    await ledger.recordEscrowHold(input);

    const before = await ledger.evaluateEligibility(input.paymentId);
    expect(before.eligible).toBe(false);
    expect(before.reasons).toContain('ORDER_NOT_COMPLETED');

    orders.get(input.orderId).status = 'COMPLETED';
    const promoted = await ledger.markEligibleForOrder(input.orderId);
    expect(promoted).toBe(1);
    expect(escrowRecordFor(input.paymentId).status).toBe('ELIGIBLE');

    const after = await ledger.evaluateEligibility(input.paymentId);
    expect(after.eligible).toBe(true);
    expect(after.reasons).toHaveLength(0);
  });

  it('exposes the ledger console to finance admins only', async () => {
    const ledger = app.get(LedgerService);
    const input = escrowInput();
    seedOrder({
      id: input.orderId,
      status: 'COMPLETED',
      businessId: input.businessId,
      buyerId: input.buyerId,
    });
    await ledger.recordEscrowHold(input);

    const financeId = await seedUser({
      email: 'finance@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'FINANCE_ADMIN',
    });
    const supportId = await seedUser({
      email: 'support@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'SUPPORT_ADMIN',
    });
    const buyerId = await seedUser({
      email: 'buyer@dukaamo.so',
      accountType: UserAccountType.CUSTOMER,
      roleCode: 'CUSTOMER',
    });

    const financeToken = await mintPortalToken(financeId, 'admin');
    const supportToken = await mintPortalToken(supportId, 'admin');
    const buyerToken = await mintPortalToken(buyerId, 'marketplace');
    const server = app.getHttpServer();

    // Authentication is required.
    await request(server).get('/api/v1/admin/ledger/accounts').expect(401);

    // Buyers (marketplace portal) and admins without `ledger.read` are denied.
    await request(server)
      .get('/api/v1/admin/ledger/accounts')
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(403);
    await request(server)
      .get('/api/v1/admin/ledger/accounts')
      .set('Authorization', `Bearer ${supportToken}`)
      .expect(403);

    // Finance admin reads the accounts with their running balances.
    const accounts = await request(server)
      .get('/api/v1/admin/ledger/accounts')
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);
    const codes = accounts.body.map((a: any) => a.code);
    expect(codes).toContain(LEDGER_ACCOUNT_CODES.CLEARING);
    expect(codes).toContain(LEDGER_ACCOUNT_CODES.ESCROW_LIABILITY);

    // Journals are listable and individually inspectable with their lines.
    const transactions = await request(server)
      .get('/api/v1/admin/ledger/transactions')
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);
    expect(transactions.body.items).toHaveLength(1);
    const transactionId = transactions.body.items[0].id as string;

    const detail = await request(server)
      .get(`/api/v1/admin/ledger/transactions/${transactionId}`)
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);
    expect(detail.body.entries).toHaveLength(2);
    expect(detail.body.totalAmount).toBe(40);

    // Escrow records and settlement eligibility are visible to finance admins.
    const escrow = await request(server)
      .get('/api/v1/admin/ledger/escrow')
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);
    expect(escrow.body.items).toHaveLength(1);
    expect(escrow.body.items[0].status).toBe('HELD');

    const eligibility = await request(server)
      .get(`/api/v1/admin/ledger/escrow/${input.paymentId}/eligibility`)
      .set('Authorization', `Bearer ${financeToken}`)
      .expect(200);
    expect(eligibility.body.eligible).toBe(true);

    // Flagging a dispute requires `payments.manage` and blocks release.
    const disputed = await request(server)
      .post(`/api/v1/admin/ledger/escrow/${input.paymentId}/dispute`)
      .set('Authorization', `Bearer ${financeToken}`)
      .send({ reason: 'Chargeback claim' })
      .expect(200);
    expect(disputed.body.status).toBe('DISPUTED');

    await expect(ledger.assertEscrowReleasable(input.paymentId)).rejects.toMatchObject({
      response: { code: 'ESCROW_DISPUTED' },
    });
  }, 30_000);
});
