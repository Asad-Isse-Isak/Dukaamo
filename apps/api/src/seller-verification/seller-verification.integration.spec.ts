import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  AuthPortal,
  BusinessDocumentType,
  BusinessType,
  DocumentReviewStatus,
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
import { SellerVerificationModule } from './seller-verification.module';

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

type StoredApplication = {
  id: string;
  applicantUserId: string;
  businessId: string | null;
  businessName: string;
  legalName: string;
  businessType: BusinessType;
  contactPhone: string;
  contactEmail: string | null;
  region: string;
  city: string;
  district: string | null;
  addressLine: string;
  taxIdOrLicenseNo: string | null;
  description: string | null;
  payoutChannel: string;
  payoutAccountMasked: string | null;
  status: VerificationStatus;
  submittedAt: Date | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  reviewNotes: string | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredDocument = {
  id: string;
  applicationId: string;
  uploadedByUserId: string;
  documentType: BusinessDocumentType;
  storageProvider: string;
  privateAssetKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  reviewStatus: DocumentReviewStatus;
  reviewNote: string | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredHistory = {
  id: string;
  applicationId: string;
  actorUserId: string | null;
  fromStatus: VerificationStatus | null;
  toStatus: VerificationStatus;
  note: string | null;
  createdAt: Date;
};

function createVerificationPrismaMock() {
  const users = new Map<string, StoredUser>();
  const sessions = new Map<string, StoredSession>();
  const roles = new Map<string, { id: string; code: string; name: string; scope: RoleScope; isSystem: boolean }>();
  const permissions = new Map<string, { id: string; code: string; resource: string; action: string }>();
  const rolePermissions: Array<{ roleId: string; permissionId: string }> = [];
  const userRoles: Array<{ id: string; userId: string; roleId: string; businessId: string | null; assignedBy: string | null }> = [];
  const businesses = new Map<string, StoredBusiness>();
  const applications = new Map<string, StoredApplication>();
  const documents = new Map<string, StoredDocument>();
  const historyRows: StoredHistory[] = [];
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

  const hydrateApplication = (app: StoredApplication) => ({
    ...app,
    documents: Array.from(documents.values()).filter((d) => d.applicationId === app.id),
    history: historyRows
      .filter((h) => h.applicationId === app.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    business: app.businessId ? businesses.get(app.businessId) ?? null : null,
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
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = businesses.get(where.id)!;
        const next = { ...existing, ...data, updatedAt: new Date() };
        businesses.set(existing.id, next);
        return next;
      },
    },
    sellerApplication: {
      findMany: async ({ where }: { where?: { applicantUserId?: string; status?: VerificationStatus } }) =>
        Array.from(applications.values())
          .filter((a) => {
            if (where?.applicantUserId && a.applicantUserId !== where.applicantUserId) return false;
            if (where?.status && a.status !== where.status) return false;
            return true;
          })
          .map(hydrateApplication),
      count: async ({ where }: { where?: { status?: VerificationStatus } }) =>
        Array.from(applications.values()).filter((a) => !where?.status || a.status === where.status).length,
      findFirst: async ({
        where,
      }: {
        where: { id?: string; applicantUserId?: string; status?: { in: VerificationStatus[] } };
      }) => {
        const found = Array.from(applications.values()).find((a) => {
          if (where.id && a.id !== where.id) return false;
          if (where.applicantUserId && a.applicantUserId !== where.applicantUserId) return false;
          if (where.status?.in && !where.status.in.includes(a.status)) return false;
          return true;
        });
        return found ? hydrateApplication(found) : null;
      },
      findUnique: async ({ where }: { where: { id: string } }) => {
        const found = applications.get(where.id);
        return found ? hydrateApplication(found) : null;
      },
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        const found = applications.get(where.id);
        if (!found) throw new Error('Not found');
        return hydrateApplication(found);
      },
      create: async ({
        data,
      }: {
        data: Omit<
          StoredApplication,
          'id' | 'businessId' | 'submittedAt' | 'reviewedByUserId' | 'reviewedAt' | 'reviewNotes' | 'rejectionReason' | 'createdAt' | 'updatedAt'
        >;
      }) => {
        const app: StoredApplication = {
          id: randomUUID(),
          businessId: null,
          submittedAt: null,
          reviewedByUserId: null,
          reviewedAt: null,
          reviewNotes: null,
          rejectionReason: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        applications.set(app.id, app);
        return app;
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const existing = applications.get(where.id)!;
        const next = { ...existing, ...data, updatedAt: new Date() };
        applications.set(existing.id, next);
        return hydrateApplication(next);
      },
    },
    businessDocument: {
      create: async ({ data }: { data: Omit<StoredDocument, 'id' | 'reviewNote' | 'createdAt' | 'updatedAt'> }) => {
        const doc: StoredDocument = {
          id: randomUUID(),
          reviewNote: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        documents.set(doc.id, doc);
        return doc;
      },
      updateMany: async ({ where, data }: { where: { applicationId: string }; data: Record<string, unknown> }) => {
        let count = 0;
        for (const doc of documents.values()) {
          if (doc.applicationId === where.applicationId) {
            documents.set(doc.id, { ...doc, ...data, updatedAt: new Date() });
            count += 1;
          }
        }
        return { count };
      },
      deleteMany: async ({ where }: { where: { id: string; applicationId: string; uploadedByUserId: string } }) => {
        const doc = documents.get(where.id);
        if (doc && doc.applicationId === where.applicationId && doc.uploadedByUserId === where.uploadedByUserId) {
          documents.delete(where.id);
          return { count: 1 };
        }
        return { count: 0 };
      },
    },
    verificationHistory: {
      create: async ({ data }: { data: Omit<StoredHistory, 'id' | 'createdAt'> }) => {
        const row: StoredHistory = { id: randomUUID(), createdAt: new Date(), ...data };
        historyRows.push(row);
        return row;
      },
    },
    verificationChallenge: { create: async () => ({ id: randomUUID() }) },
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
    _stores: { auditLogs, businesses, applications },
  };
}

describe('Phase 7 Seller Registration & Admin Verification (Supertest)', () => {
  let app: INestApplication;
  let prismaMock: ReturnType<typeof createVerificationPrismaMock>;

  beforeEach(async () => {
    prismaMock = createVerificationPrismaMock();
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
        SellerVerificationModule,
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

  it('runs full Seller KYC onboarding -> MORE_INFO_REQUIRED -> APPROVE -> Business creation & RBAC scoping', async () => {
    const opsAdmin = await loginAsAdmin('ops@dukaamo.so', 'OPS_ADMIN');
    const marketingAdmin = await loginAsAdmin('mkt@dukaamo.so', 'MARKETING_ADMIN');

    const seller = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Halima Trade',
        email: 'halima@banadir.so',
        password: 'Password123',
        accountType: 'CUSTOMER',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    const rival = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Rival Seller',
        email: 'rival@dukaamo.so',
        password: 'Password123',
        accountType: 'SELLER',
        clientApp: 'marketplace-mobile',
      })
      .expect(201);

    // Create draft application
    const draft = await request(app.getHttpServer())
      .post('/api/v1/sellers/applications')
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .send({
        businessName: 'Banadir Wholesale Mart',
        legalName: 'Banadir Wholesale Mart LLC',
        businessType: 'WHOLESALER',
        contactPhone: '0615001122',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Maka Al Mukarama Rd',
      })
      .expect(201);
    expect(draft.body.status).toBe('DRAFT');
    expect(draft.body.contactPhone).toBe('+252615001122');

    // Submission without KYC document must fail
    await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${draft.body.id}/submit`)
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .expect(400);

    // Rival cannot attach document or submit another user's application (IDOR protection)
    await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${draft.body.id}/documents`)
      .set('Authorization', `Bearer ${rival.body.accessToken}`)
      .send({
        documentType: 'BUSINESS_LICENSE',
        privateAssetKey: 'kyc/private/rival-doc.pdf',
        fileName: 'rival.pdf',
        mimeType: 'application/pdf',
        byteSize: 1024,
      })
      .expect(404);

    // Reject public URL inside privateAssetKey
    await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${draft.body.id}/documents`)
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .send({
        documentType: 'BUSINESS_LICENSE',
        privateAssetKey: 'https://public.example.com/license.pdf',
        fileName: 'license.pdf',
        mimeType: 'application/pdf',
        byteSize: 2048,
      })
      .expect(400);

    // Attach valid private KYC document & submit
    await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${draft.body.id}/documents`)
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .send({
        documentType: 'BUSINESS_LICENSE',
        privateAssetKey: 'kyc/private/banadir-license.pdf',
        fileName: 'banadir-license.pdf',
        mimeType: 'application/pdf',
        byteSize: 20480,
      })
      .expect(201);

    const submitted = await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${draft.body.id}/submit`)
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .expect(200);
    expect(submitted.body.status).toBe('SUBMITTED');

    // Seller & Marketing Admin without sellers.verify are blocked from Admin Verification Queue
    await request(app.getHttpServer())
      .get('/api/v1/admin/seller-applications')
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/seller-applications')
      .set('Authorization', `Bearer ${marketingAdmin.accessToken}`)
      .expect(403);

    // Ops Admin starts review -> requests more info -> seller updates & resubmits -> Ops Admin approves
    const underReview = await request(app.getHttpServer())
      .post(`/api/v1/admin/seller-applications/${draft.body.id}/review`)
      .set('Authorization', `Bearer ${opsAdmin.accessToken}`)
      .send({ decision: 'START_REVIEW', note: 'Checking Banadir chamber license' })
      .expect(200);
    expect(underReview.body.status).toBe('UNDER_REVIEW');

    const moreInfo = await request(app.getHttpServer())
      .post(`/api/v1/admin/seller-applications/${draft.body.id}/review`)
      .set('Authorization', `Bearer ${opsAdmin.accessToken}`)
      .send({ decision: 'REQUEST_MORE_INFO', note: 'Add tax ID reference' })
      .expect(200);
    expect(moreInfo.body.status).toBe('MORE_INFO_REQUIRED');

    await request(app.getHttpServer())
      .patch(`/api/v1/sellers/applications/${draft.body.id}`)
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .send({ taxIdOrLicenseNo: 'SO-TAX-8812' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${draft.body.id}/submit`)
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .expect(200);

    const approved = await request(app.getHttpServer())
      .post(`/api/v1/admin/seller-applications/${draft.body.id}/review`)
      .set('Authorization', `Bearer ${opsAdmin.accessToken}`)
      .send({ decision: 'APPROVE', note: 'Verified KYC complete' })
      .expect(200);

    expect(approved.body.status).toBe('APPROVED');
    expect(approved.body.business).toBeTruthy();
    expect(approved.body.business.isPubliclyActive).toBe(true);
    expect(approved.body.documents[0].reviewStatus).toBe('APPROVED');
    expect(prismaMock._stores.auditLogs.length).toBeGreaterThanOrEqual(3);

    // Applicant now has business-scoped SELLER_OWNER access
    const accessAfter = await request(app.getHttpServer())
      .get('/api/v1/rbac/me')
      .set('Authorization', `Bearer ${seller.body.accessToken}`)
      .expect(200);
    expect(accessAfter.body.canAccessSellerCenter).toBe(true);
    expect(accessAfter.body.businessScopes[approved.body.business.id]).toContain('shops.manage');

    // Suspend disables public business visibility
    const suspended = await request(app.getHttpServer())
      .post(`/api/v1/admin/seller-applications/${draft.body.id}/review`)
      .set('Authorization', `Bearer ${opsAdmin.accessToken}`)
      .send({ decision: 'SUSPEND', note: 'Compliance hold' })
      .expect(200);
    expect(suspended.body.status).toBe('SUSPENDED');
    expect(suspended.body.business.isPubliclyActive).toBe(false);
  });
});
