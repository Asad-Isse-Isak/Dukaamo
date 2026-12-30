import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AuthPortal, RoleScope, UserAccountType, UserStatus } from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { generateTotpCode, hashPassword } from '../auth/crypto.util';
import { CorrelationIdMiddleware } from '../common/correlation-id.middleware';
import { AllExceptionsFilter } from '../common/http-exception.filter';
import { configureApp } from '../main';
import { PlatformModule } from '../platform/platform.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { RedisModule } from '../redis/redis.module';
import { RedisService } from '../redis/redis.service';
import { SYSTEM_PERMISSIONS, SYSTEM_ROLES } from './rbac.constants';
import { RbacModule } from './rbac.module';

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

type StoredRole = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scope: RoleScope;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type StoredPermission = {
  id: string;
  code: string;
  resource: string;
  action: string;
  description: string | null;
  createdAt: Date;
};

type StoredUserRole = {
  id: string;
  userId: string;
  roleId: string;
  businessId: string | null;
  assignedBy: string | null;
  createdAt: Date;
};

function createRbacPrismaMock() {
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, StoredSession>();
  const roles = new Map<string, StoredRole>();
  const permissions = new Map<string, StoredPermission>();
  const rolePermissions: Array<{ roleId: string; permissionId: string; createdAt: Date }> = [];
  const userRoles = new Map<string, StoredUserRole>();
  const securityEvents: Array<Record<string, unknown>> = [];
  const auditLogs: Array<Record<string, unknown>> = [];

  for (const perm of SYSTEM_PERMISSIONS) {
    const id = randomUUID();
    permissions.set(id, {
      id,
      code: perm.code,
      resource: perm.resource,
      action: perm.action,
      description: perm.description,
      createdAt: new Date(),
    });
  }

  const permByCode = new Map(Array.from(permissions.values()).map((p) => [p.code, p]));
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
    for (const code of roleDef.permissions) {
      const p = permByCode.get(code);
      if (p) {
        rolePermissions.push({ roleId: id, permissionId: p.id, createdAt: new Date() });
      }
    }
  }

  const hydrateRole = (role: StoredRole) => ({
    ...role,
    rolePermissions: rolePermissions
      .filter((rp) => rp.roleId === role.id)
      .map((rp) => ({
        ...rp,
        permission: permissions.get(rp.permissionId)!,
      })),
  });

  return {
    ping: jest.fn().mockResolvedValue('up'),
    $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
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
    verificationChallenge: {
      create: async () => ({ id: randomUUID() }),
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
    role: {
      findMany: async () =>
        Array.from(roles.values())
          .sort((a, b) => a.code.localeCompare(b.code))
          .map(hydrateRole),
      findUnique: async ({ where }: { where: { id?: string; code?: string } }) => {
        const found = where.id
          ? roles.get(where.id)
          : Array.from(roles.values()).find((r) => r.code === where.code);
        return found ? hydrateRole(found) : null;
      },
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const found = roles.get(where.id);
        if (!found) throw new Error('Not found');
        return hydrateRole(found);
      },
      create: async ({
        data,
      }: {
        data: {
          code: string;
          name: string;
          description: string | null;
          scope: RoleScope;
          isSystem: boolean;
          rolePermissions?: { create: Array<{ permissionId: string }> };
        };
      }) => {
        const role: StoredRole = {
          id: randomUUID(),
          code: data.code,
          name: data.name,
          description: data.description,
          scope: data.scope,
          isSystem: data.isSystem,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        roles.set(role.id, role);
        for (const item of data.rolePermissions?.create ?? []) {
          rolePermissions.push({ roleId: role.id, permissionId: item.permissionId, createdAt: new Date() });
        }
        return hydrateRole(role);
      },
    },
    permission: {
      findMany: async ({ where }: { where?: { code?: { in: string[] } } } = {}) => {
        const all = Array.from(permissions.values()).sort((a, b) => a.code.localeCompare(b.code));
        if (where?.code?.in) {
          return all.filter((p) => where.code!.in.includes(p.code));
        }
        return all;
      },
    },
    rolePermission: {
      deleteMany: async ({ where }: { where: { roleId: string } }) => {
        let count = 0;
        for (let i = rolePermissions.length - 1; i >= 0; i -= 1) {
          if (rolePermissions[i].roleId === where.roleId) {
            rolePermissions.splice(i, 1);
            count += 1;
          }
        }
        return { count };
      },
      createMany: async ({ data }: { data: Array<{ roleId: string; permissionId: string }> }) => {
        for (const row of data) {
          rolePermissions.push({ ...row, createdAt: new Date() });
        }
        return { count: data.length };
      },
    },
    userRole: {
      findFirst: async ({ where }: { where: { userId: string; roleId: string; businessId: string | null } }) => {
        for (const ur of userRoles.values()) {
          if (ur.userId === where.userId && ur.roleId === where.roleId && ur.businessId === where.businessId) {
            return ur;
          }
        }
        return null;
      },
      findMany: async ({ where }: { where: { userId: string } }) => {
        return Array.from(userRoles.values())
          .filter((ur) => ur.userId === where.userId)
          .map((ur) => ({
            ...ur,
            role: hydrateRole(roles.get(ur.roleId)!),
          }));
      },
      create: async ({ data }: { data: Omit<StoredUserRole, 'id' | 'createdAt'> }) => {
        const ur: StoredUserRole = {
          id: randomUUID(),
          createdAt: new Date(),
          ...data,
        };
        userRoles.set(ur.id, ur);
        return {
          ...ur,
          role: roles.get(ur.roleId)!,
        };
      },
      deleteMany: async ({ where }: { where: { userId: string; roleId: string; businessId: string | null } }) => {
        let count = 0;
        for (const [id, ur] of userRoles.entries()) {
          if (ur.userId === where.userId && ur.roleId === where.roleId && ur.businessId === where.businessId) {
            userRoles.delete(id);
            count += 1;
          }
        }
        return { count };
      },
    },
    _stores: { securityEvents, auditLogs, roles },
  };
}

describe('Phase 5 RBAC, CASL & Authorization Boundaries (Supertest)', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createRbacPrismaMock>;

  beforeEach(async () => {
    prismaMock = createRbacPrismaMock();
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
        RbacModule,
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

  async function loginAsAdmin(email: string, roleCode: string) {
    const hash = await hashPassword('AdminStrong123');
    const user = await prismaMock.user.create({
      data: {
        fullName: `${roleCode} User`,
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

  it('resolves CUSTOMER and SELLER baseline RBAC and blocks admin RBAC endpoints from customer/seller tokens', async () => {
    const cust = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Customer One',
        email: 'cust1@dukaamo.so',
        password: 'Password123',
        accountType: 'CUSTOMER',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    const custAccess = await request(app.getHttpServer())
      .get('/api/v1/rbac/me')
      .set('Authorization', `Bearer ${cust.body.accessToken}`)
      .expect(200);
    expect(custAccess.body.roles).toContain('CUSTOMER');
    expect(custAccess.body.canAccessSellerCenter).toBe(false);
    expect(custAccess.body.canAccessAdminPortal).toBe(false);

    // Customer cannot read or manage admin roles (Broken Access Control check)
    const deniedRoles = await request(app.getHttpServer())
      .get('/api/v1/rbac/roles')
      .set('Authorization', `Bearer ${cust.body.accessToken}`)
      .expect(403);
    expect(deniedRoles.body.code).toBe('PORTAL_ACCESS_DENIED');

    const seller = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Seller One',
        email: 'seller1@dukaamo.so',
        password: 'Password123',
        accountType: 'SELLER',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    const sellerAccess = await request(app.getHttpServer())
      .get('/api/v1/rbac/me')
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .expect(200);
    expect(sellerAccess.body.roles).toContain('SELLER_OWNER');
    expect(sellerAccess.body.canAccessSellerCenter).toBe(true);
    expect(sellerAccess.body.canAccessAdminPortal).toBe(false);

    // Seller cannot create roles or escalate privileges
    await request(app.getHttpServer())
      .post('/api/v1/rbac/roles')
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .send({
        code: 'HACK_ROLE',
        name: 'Hack',
        scope: 'PLATFORM',
        permissionCodes: ['roles.manage'],
      })
      .expect(403);
  });

  it('enforces Finance Admin least-privilege vs Super Admin RBAC management and prevents self-revocation', async () => {
    const finance = await loginAsAdmin('finance@dukaamo.so', 'FINANCE_ADMIN');
    const superAdmin = await loginAsAdmin('super@dukaamo.so', 'SUPER_ADMIN');

    // Finance Admin can read /rbac/me and /rbac/roles (admin_portal.access), but CANNOT manage permissions or roles
    const finMe = await request(app.getHttpServer())
      .get('/api/v1/rbac/me')
      .set('Authorization', `Bearer ${finance.accessToken}`)
      .expect(200);
    expect(finMe.body.roles).toEqual(['FINANCE_ADMIN']);
    expect(finMe.body.permissions).toContain('withdrawals.approve');
    expect(finMe.body.permissions).not.toContain('roles.manage');

    const finDenied = await request(app.getHttpServer())
      .get('/api/v1/rbac/permissions')
      .set('Authorization', `Bearer ${finance.accessToken}`)
      .expect(403);
    expect(finDenied.body.code).toBe('PERMISSION_DENIED');

    // Super Admin can list permissions, create a custom role, assign business-scoped seller staff role, and audit is recorded
    const perms = await request(app.getHttpServer())
      .get('/api/v1/rbac/permissions')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(perms.body.length).toBeGreaterThanOrEqual(20);

    const customRole = await request(app.getHttpServer())
      .post('/api/v1/rbac/roles')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({
        code: 'CATALOG_AUDITOR',
        name: 'Catalog Auditor',
        scope: 'PLATFORM',
        permissionCodes: ['admin_portal.access', 'products.read', 'products.moderate'],
      })
      .expect(201);
    expect(customRole.body.code).toBe('CATALOG_AUDITOR');
    expect(customRole.body.isSystem).toBe(false);

    // Block assigning PLATFORM role to a CUSTOMER user (privilege escalation prevention)
    const cust = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Regular Shopper',
        email: 'shopper@dukaamo.so',
        password: 'Password123',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    const escalation = await request(app.getHttpServer())
      .post(`/api/v1/rbac/users/${cust.body.user.id}/roles`)
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ roleCode: 'FINANCE_ADMIN' })
      .expect(403);
    expect(escalation.body.code).toBe('ROLE_SCOPE_MISMATCH');

    // Business-scoped seller staff role assignment works for customer/seller user
    const bizId = randomUUID();
    const staffAssign = await request(app.getHttpServer())
      .post(`/api/v1/rbac/users/${cust.body.user.id}/roles`)
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .send({ roleCode: 'SELLER_CATALOG', businessId: bizId })
      .expect(201);
    expect(staffAssign.body.businessId).toBe(bizId);

    const updatedAccess = await request(app.getHttpServer())
      .get(`/api/v1/rbac/users/${cust.body.user.id}/access`)
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    expect(updatedAccess.body.businessScopes[bizId]).toContain('products.write');

    // Block Super Admin from revoking their own SUPER_ADMIN role
    const rolesList = await request(app.getHttpServer())
      .get('/api/v1/rbac/roles')
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .expect(200);
    const superRole = (rolesList.body as Array<{ id: string; code: string }>).find(
      (r) => r.code === 'SUPER_ADMIN',
    )!;

    await request(app.getHttpServer())
      .delete(`/api/v1/rbac/users/${superAdmin.user.id}/roles/${superRole.id}`)
      .set('Authorization', `Bearer ${superAdmin.accessToken}`)
      .expect(403);

    expect(prismaMock._stores.auditLogs.length).toBeGreaterThanOrEqual(2);
    expect(
      prismaMock._stores.securityEvents.some((ev) => ev.eventType === 'PERMISSION_DENIED'),
    ).toBe(true);
  });
});
