import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import {
  BusinessDocumentType,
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
import { SellerVerificationModule } from '../seller-verification/seller-verification.module';
import { signCloudinaryParams } from './cloudinary-signing.util';
import { MEDIA_CLEANUP_QUEUE, MediaCleanupProcessor } from './media-cleanup.processor';
import { MediaModule } from './media.module';

type StoredMediaAsset = {
  id: string;
  ownerUserId: string;
  businessId: string | null;
  applicationId: string | null;
  purpose: MediaPurpose;
  accessMode: MediaAccessMode;
  resourceType: MediaResourceType;
  provider: string;
  publicId: string;
  assetKey: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  format: string | null;
  cloudinaryVersion: string | null;
  secureUrl: string | null;
  status: MediaAssetStatus;
  confirmedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

describe('Phase 9 — Cloudinary Media Infrastructure Integration & Security (Supertest)', () => {
  const TEST_SECRET = 'dukaamo_test_cloudinary_secret_key_99';
  let app: INestApplication;
  let queuedJobs: Array<{ name: string; data: unknown }>;
  let users: Map<string, any>;
  let sessions: Map<string, any>;
  let roles: Map<string, any>;
  let permissions: Map<string, any>;
  let rolePermissions: Array<{ roleId: string; permissionId: string }>;
  let userRoles: Array<{ id: string; userId: string; roleId: string; businessId: string | null }>;
  let businesses: Map<string, any>;
  let applications: Map<string, any>;
  let documents: Map<string, any>;
  let histories: Array<any>;
  let shopProfiles: Map<string, any>;
  let mediaAssets: Map<string, StoredMediaAsset>;
  let auditLogs: Array<any>;
  let jobRecords: Array<any>;
  let prismaMock: any;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_at_least_32_characters_long';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_at_least_32_characters_long';
    process.env.MFA_ENCRYPTION_KEY = 'test_mfa_encrypt_key_at_least_32_chars_long';
    process.env.CLOUDINARY_CLOUD_NAME = 'dukaamo-test-cloud';
    process.env.CLOUDINARY_API_KEY = '998877665544';
    process.env.CLOUDINARY_API_SECRET = TEST_SECRET;
    process.env.CLOUDINARY_PRIVATE_URL_TTL_SECONDS = '120';

    queuedJobs = [];
    users = new Map();
    sessions = new Map();
    roles = new Map();
    permissions = new Map();
    rolePermissions = [];
    userRoles = [];
    businesses = new Map();
    applications = new Map();
    documents = new Map();
    histories = [];
    shopProfiles = new Map();
    mediaAssets = new Map();
    auditLogs = [];
    jobRecords = [];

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

    prismaMock = {
      ping: jest.fn().mockResolvedValue('up'),
      $transaction: async (arg: any) => (typeof arg === 'function' ? arg(prismaMock) : Promise.all(arg)),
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
      featureFlag: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      backgroundJobRecord: {
        upsert: jest.fn(async ({ create }: any) => {
          const row = { id: randomUUID(), ...create };
          jobRecords.push(row);
          return row;
        }),
        updateMany: jest.fn(async () => ({ count: 1 })),
      },
      business: {
        findUnique: jest.fn(async ({ where, include }: any) => {
          const b = businesses.get(where.id);
          if (!b) return null;
          return {
            ...b,
            ...(include?.shopProfile
              ? {
                  shopProfile:
                    Array.from(shopProfiles.values()).find((s) => s.businessId === b.id) ?? null,
                }
              : {}),
          };
        }),
      },
      shopProfile: {
        findUnique: jest.fn(async ({ where }: any) => {
          if (where.slug) return Array.from(shopProfiles.values()).find((s) => s.slug === where.slug) ?? null;
          if (where.businessId) return Array.from(shopProfiles.values()).find((s) => s.businessId === where.businessId) ?? null;
          return null;
        }),
        create: jest.fn(async ({ data }: any) => {
          const row = { id: randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
          shopProfiles.set(row.id, row);
          return row;
        }),
      },
      sellerApplication: {
        findMany: jest.fn(async ({ where }: any) =>
          Array.from(applications.values()).filter((a) => a.applicantUserId === where.applicantUserId),
        ),
        findFirst: jest.fn(async ({ where }: any) => {
          const found = Array.from(applications.values()).find(
            (a) => a.id === where.id && (!where.applicantUserId || a.applicantUserId === where.applicantUserId),
          );
          if (!found) return null;
          return {
            ...found,
            documents: Array.from(documents.values()).filter((d) => d.applicationId === found.id),
            history: histories.filter((h) => h.applicationId === found.id),
            business: found.businessId ? businesses.get(found.businessId) ?? null : null,
          };
        }),
        findUniqueOrThrow: jest.fn(async ({ where }: any) => {
          const found = applications.get(where.id);
          if (!found) throw new Error('Application not found');
          return {
            ...found,
            documents: Array.from(documents.values()).filter((d) => d.applicationId === found.id),
            history: histories.filter((h) => h.applicationId === found.id),
            business: found.businessId ? businesses.get(found.businessId) ?? null : null,
          };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const found = applications.get(where.id);
          const next = { ...found, ...data, updatedAt: new Date() };
          applications.set(where.id, next);
          return {
            ...next,
            documents: Array.from(documents.values()).filter((d) => d.applicationId === next.id),
            history: histories.filter((h) => h.applicationId === next.id),
            business: null,
          };
        }),
      },
      businessDocument: {
        create: jest.fn(async ({ data }: any) => {
          const row = { id: randomUUID(), ...data, createdAt: new Date(), updatedAt: new Date() };
          documents.set(row.id, row);
          return row;
        }),
      },
      verificationHistory: {
        create: jest.fn(async ({ data }: any) => {
          const row = { id: randomUUID(), ...data, createdAt: new Date() };
          histories.push(row);
          return row;
        }),
      },
      mediaAsset: {
        create: jest.fn(async ({ data }: any) => {
          const now = new Date();
          const row: StoredMediaAsset = {
            width: null,
            height: null,
            format: null,
            cloudinaryVersion: null,
            secureUrl: null,
            confirmedAt: null,
            deletedAt: null,
            businessId: null,
            applicationId: null,
            provider: 'cloudinary',
            status: MediaAssetStatus.PENDING,
            ...data,
            createdAt: now,
            updatedAt: now,
          };
          mediaAssets.set(row.id, row);
          return row;
        }),
        findUnique: jest.fn(async ({ where, include }: any) => {
          const found = where.id
            ? mediaAssets.get(where.id)
            : where.assetKey
              ? Array.from(mediaAssets.values()).find((m) => m.assetKey === where.assetKey)
              : null;
          if (!found) return null;
          if (!include?.documents) return found;
          const attachedDocs = Array.from(documents.values())
            .filter((d) => d.mediaAssetId === found.id)
            .map((d) => ({ ...d, application: applications.get(d.applicationId) }));
          return { ...found, documents: attachedDocs };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const found = mediaAssets.get(where.id)!;
          const next = { ...found, ...data, updatedAt: new Date() };
          mediaAssets.set(where.id, next);
          return next;
        }),
        findMany: jest.fn(async ({ where }: any) => {
          return Array.from(mediaAssets.values()).filter((m) => {
            if (where.ownerUserId && m.ownerUserId !== where.ownerUserId) return false;
            if (where.purpose && m.purpose !== where.purpose) return false;
            if (typeof where.status === 'string' && m.status !== where.status) return false;
            if (where.status?.not && m.status === where.status.not) return false;
            return true;
          });
        }),
        count: jest.fn(async ({ where }: any) => {
          return Array.from(mediaAssets.values()).filter((m) => {
            if (where.ownerUserId && m.ownerUserId !== where.ownerUserId) return false;
            if (where.purpose && m.purpose !== where.purpose) return false;
            if (typeof where.status === 'string' && m.status !== where.status) return false;
            if (where.status?.not && m.status === where.status.not) return false;
            return true;
          }).length;
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          let count = 0;
          for (const [id, m] of mediaAssets.entries()) {
            const hasDocs = Array.from(documents.values()).some((d) => d.mediaAssetId === m.id);
            if (
              m.status === where.status &&
              m.createdAt < where.createdAt.lt &&
              !(where.documents?.none && hasDocs)
            ) {
              mediaAssets.set(id, { ...m, ...data, updatedAt: new Date() });
              count += 1;
            }
          }
          return { count };
        }),
      },
    };

    const redisMock = {
      ping: jest.fn().mockResolvedValue('up'),
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
      incr: jest.fn().mockResolvedValue(1),
      expire: jest.fn().mockResolvedValue(1),
    };

    const queueMock = {
      add: jest.fn(async (name: string, data: unknown) => {
        const jobId = `job-${queuedJobs.length + 1}`;
        queuedJobs.push({ name, data });
        return { id: jobId };
      }),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        ThrottlerModule.forRoot([{ ttl: 60_000, limit: 200 }]),
        PrismaModule,
        RedisModule,
        RbacModule,
        AuthModule,
        SellerVerificationModule,
        BusinessesModule,
        MediaModule,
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
      .overrideProvider(getQueueToken(MEDIA_CLEANUP_QUEUE))
      .useValue(queueMock)
      .compile();

    app = moduleRef.createNestApplication();
    const correlationMiddleware = new CorrelationIdMiddleware();
    app.use(correlationMiddleware.use.bind(correlationMiddleware));
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    await app.close();
  });

  async function seedUser(opts: {
    email: string;
    accountType: UserAccountType;
    roleCode: string;
    businessId?: string | null;
    mfaSecret?: string;
  }) {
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
      mfaEnabled: Boolean(opts.mfaSecret),
      mfaSecretEncrypted: null,
      mfaBackupCodesHash: [],
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const role = Array.from(roles.values()).find((r) => r.code === opts.roleCode)!;
    userRoles.push({ id: randomUUID(), userId: id, roleId: role.id, businessId: opts.businessId ?? null });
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

  it('enforces Cloudinary config readiness, MIME/extension validation, signature verification, private KYC access control, and cleanup locking', async () => {
    const sellerABizId = randomUUID();
    const sellerBBizId = randomUUID();
    const sellerAId = await seedUser({
      email: 'sellera@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: sellerABizId,
    });
    const sellerBId = await seedUser({
      email: 'sellerb@dukaamo.so',
      accountType: UserAccountType.SELLER,
      roleCode: 'SELLER_OWNER',
      businessId: sellerBBizId,
    });
    await seedUser({
      email: 'marketing@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'MARKETING_ADMIN',
    });
    await seedUser({
      email: 'ops@dukaamo.so',
      accountType: UserAccountType.ADMIN,
      roleCode: 'OPS_ADMIN',
    });

    businesses.set(sellerABizId, {
      id: sellerABizId,
      ownerUserId: sellerAId,
      legalName: 'Seller A LLC',
      displayName: 'Seller A Mart',
      slug: 'seller-a-mart',
      businessType: BusinessType.RETAIL_SHOP,
      verificationStatus: VerificationStatus.APPROVED,
      contactPhone: '+252615000001',
      contactEmail: 'sellera@dukaamo.so',
      region: 'Banadir',
      city: 'Mogadishu',
      isPubliclyActive: true,
      approvedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    businesses.set(sellerBBizId, {
      id: sellerBBizId,
      ownerUserId: sellerBId,
      legalName: 'Seller B LLC',
      displayName: 'Seller B Mart',
      slug: 'seller-b-mart',
      businessType: BusinessType.RETAIL_SHOP,
      verificationStatus: VerificationStatus.APPROVED,
      contactPhone: '+252615000002',
      contactEmail: 'sellerb@dukaamo.so',
      region: 'Banadir',
      city: 'Mogadishu',
      isPubliclyActive: true,
      approvedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const appId = randomUUID();
    applications.set(appId, {
      id: appId,
      applicantUserId: sellerAId,
      businessId: null,
      businessName: 'Seller A Expansion',
      legalName: 'Seller A LLC',
      businessType: BusinessType.RETAIL_SHOP,
      contactPhone: '+252615000001',
      contactEmail: 'sellera@dukaamo.so',
      region: 'Banadir',
      city: 'Mogadishu',
      district: 'Hodan',
      addressLine: 'Maka Al Mukarama',
      taxIdOrLicenseNo: 'TIN-123',
      description: null,
      payoutChannel: 'WAAFIPAY',
      payoutAccountMasked: null,
      status: VerificationStatus.DRAFT,
      submittedAt: null,
      reviewedAt: null,
      reviewNotes: null,
      rejectionReason: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const tokenA = await loginMarketplace('sellera@dukaamo.so');
    const tokenB = await loginMarketplace('sellerb@dukaamo.so');
    const marketingToken = await loginAdmin('marketing@dukaamo.so');
    const opsToken = await loginAdmin('ops@dukaamo.so');

    // 1. Config status check
    const cfg = await request(app.getHttpServer())
      .get('/api/v1/media/config-status')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(cfg.body.configured).toBe(true);

    // 2. Reject SVG XSS, extension spoofing, oversized file, and cross-business IDOR
    await request(app.getHttpServer())
      .post('/api/v1/media/upload-signature')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        purpose: 'SHOP_LOGO',
        businessId: sellerABizId,
        fileName: 'xss.svg',
        mimeType: 'image/svg+xml',
        byteSize: 1024,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/media/upload-signature')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        purpose: 'KYC_DOCUMENT',
        fileName: 'malware.exe',
        mimeType: 'application/pdf',
        byteSize: 2048,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/media/upload-signature')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        purpose: 'SHOP_LOGO',
        businessId: sellerABizId,
        fileName: 'huge.png',
        mimeType: 'image/png',
        byteSize: 4_000_000,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/media/upload-signature')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        purpose: 'SHOP_LOGO',
        businessId: sellerBBizId,
        fileName: 'logo.png',
        mimeType: 'image/png',
        byteSize: 4096,
      })
      .expect(403);

    // 3. Sign & confirm public SHOP_LOGO upload + block forged confirmation signature
    const logoSigRes = await request(app.getHttpServer())
      .post('/api/v1/media/upload-signature')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        purpose: 'SHOP_LOGO',
        businessId: sellerABizId,
        fileName: 'store-logo.png',
        mimeType: 'image/png',
        byteSize: 24500,
      })
      .expect(201);

    expect(logoSigRes.body.accessMode).toBe('PUBLIC');
    expect(logoSigRes.body.deliveryType).toBe('upload');
    const logoFullPublicId = `${logoSigRes.body.folder}/${logoSigRes.body.publicId}`;

    // Forged signature rejected
    await request(app.getHttpServer())
      .post(`/api/v1/media/${logoSigRes.body.assetId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        cloudinaryVersion: '1700001000',
        cloudinarySignature: '0'.repeat(40),
        format: 'png',
        byteSize: 24500,
      })
      .expect(400);

    // Cross-seller confirm rejected
    const validLogoRespSig = signCloudinaryParams(
      { public_id: logoFullPublicId, version: '1700001000' },
      TEST_SECRET,
    );
    await request(app.getHttpServer())
      .post(`/api/v1/media/${logoSigRes.body.assetId}/confirm`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        cloudinaryVersion: '1700001000',
        cloudinarySignature: validLogoRespSig,
        format: 'png',
        byteSize: 24500,
      })
      .expect(403);

    const confirmedLogo = await request(app.getHttpServer())
      .post(`/api/v1/media/${logoSigRes.body.assetId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        cloudinaryVersion: '1700001000',
        cloudinarySignature: validLogoRespSig,
        format: 'png',
        byteSize: 24500,
        width: 512,
        height: 512,
      })
      .expect(201);
    expect(confirmedLogo.body.status).toBe('READY');
    expect(confirmedLogo.body.secureUrl).toContain('f_auto,q_auto/v1700001000/');

    // 4. Sign & confirm private KYC_DOCUMENT
    const kycSigRes = await request(app.getHttpServer())
      .post('/api/v1/media/upload-signature')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        purpose: 'KYC_DOCUMENT',
        applicationId: appId,
        fileName: 'business-license.pdf',
        mimeType: 'application/pdf',
        byteSize: 92000,
      })
      .expect(201);
    expect(kycSigRes.body.accessMode).toBe('AUTHENTICATED');
    expect(kycSigRes.body.deliveryType).toBe('authenticated');
    expect(kycSigRes.body.resourceType).toBe('raw');

    const kycFullPublicId = `${kycSigRes.body.folder}/${kycSigRes.body.publicId}`;
    const validKycSig = signCloudinaryParams(
      { public_id: kycFullPublicId, version: '1700002000' },
      TEST_SECRET,
    );

    const confirmedKyc = await request(app.getHttpServer())
      .post(`/api/v1/media/${kycSigRes.body.assetId}/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        cloudinaryVersion: '1700002000',
        cloudinarySignature: validKycSig,
        format: 'pdf',
        byteSize: 92000,
      })
      .expect(201);
    expect(confirmedKyc.body.secureUrl).toBeNull();

    // Private KYC asset forbidden on public ShopProfile
    await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${sellerABizId}/shop`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        displayName: 'Seller A Mart',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Maka Al Mukarama',
        logoAssetKey: confirmedKyc.body.assetKey,
      })
      .expect(400);

    // Public asset succeeds on ShopProfile
    await request(app.getHttpServer())
      .put(`/api/v1/seller/businesses/${sellerABizId}/shop`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        displayName: 'Seller A Mart',
        region: 'Banadir',
        city: 'Mogadishu',
        addressLine: 'Maka Al Mukarama',
        logoAssetKey: confirmedLogo.body.assetKey,
      })
      .expect(200);

    // Private KYC access isolation: Seller B & MARKETING_ADMIN blocked, OPS_ADMIN + owner allowed + audited
    await request(app.getHttpServer())
      .get(`/api/v1/media/${confirmedKyc.body.id}/access-url`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/media/${confirmedKyc.body.id}/access-url`)
      .set('Authorization', `Bearer ${marketingToken}`)
      .expect(403);

    const opsAccess = await request(app.getHttpServer())
      .get(`/api/v1/media/${confirmedKyc.body.id}/access-url`)
      .set('Authorization', `Bearer ${opsToken}`)
      .expect(200);
    expect(opsAccess.body.accessMode).toBe('AUTHENTICATED');
    expect(opsAccess.body.url).toContain('type=authenticated');
    expect(opsAccess.body.url).toContain('expires_at=');
    expect(auditLogs.some((log) => log.action === 'MEDIA_PRIVATE_URL_ISSUED')).toBe(true);

    // 5. Attach KYC document via mediaAssetId, submit application, verify delete is locked
    const attached = await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${appId}/documents`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        documentType: BusinessDocumentType.BUSINESS_LICENSE,
        mediaAssetId: confirmedKyc.body.id,
        privateAssetKey: confirmedKyc.body.assetKey,
        fileName: 'business-license.pdf',
        mimeType: 'application/pdf',
        byteSize: 92000,
      })
      .expect(201);
    expect(attached.body.storageProvider).toBe('cloudinary');
    expect(attached.body.mediaAssetId).toBe(confirmedKyc.body.id);

    await request(app.getHttpServer())
      .post(`/api/v1/sellers/applications/${appId}/submit`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/media/${confirmedKyc.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(400);

    // 6. Unattached logo delete queues BullMQ cleanup
    const deleted = await request(app.getHttpServer())
      .delete(`/api/v1/media/${confirmedLogo.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
    expect(deleted.body).toEqual({ deleted: true, queuedCleanup: true });
    expect(queuedJobs.length).toBe(1);

    // 7. When Cloudinary env vars are absent, service fails closed (503) instead of faking URLs
    delete process.env.CLOUDINARY_API_SECRET;
    await request(app.getHttpServer())
      .post('/api/v1/media/upload-signature')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        purpose: 'AVATAR',
        fileName: 'avatar.jpg',
        mimeType: 'image/jpeg',
        byteSize: 2048,
      })
      .expect(503);

    // 8. Orphan cleanup processor skips KYC-linked docs and purges stale unattached pending assets
    const stalePendingId = randomUUID();
    const oldTime = new Date(Date.now() - 48 * 3600 * 1000);
    mediaAssets.set(stalePendingId, {
      id: stalePendingId,
      ownerUserId: sellerAId,
      businessId: null,
      applicationId: null,
      purpose: MediaPurpose.AVATAR,
      accessMode: MediaAccessMode.PUBLIC,
      resourceType: MediaResourceType.IMAGE,
      provider: 'cloudinary',
      publicId: 'dukaamo/avatars/stale',
      assetKey: 'dukaamo/avatars/stale',
      fileName: 'stale.jpg',
      mimeType: 'image/jpeg',
      byteSize: 1024,
      width: null,
      height: null,
      format: null,
      cloudinaryVersion: null,
      secureUrl: null,
      status: MediaAssetStatus.PENDING,
      confirmedAt: null,
      deletedAt: null,
      createdAt: oldTime,
      updatedAt: oldTime,
    });
    const processor = new MediaCleanupProcessor(prismaMock, { get: () => '' } as any);
    const sweepResult = await processor.process({
      id: 'sweep-1',
      attemptsMade: 0,
      data: { taskType: 'purge-orphan-media', olderThanHours: 24 },
    } as any);
    expect(sweepResult.purgedCount).toBe(1);
    expect(mediaAssets.get(stalePendingId)?.status).toBe(MediaAssetStatus.DELETED);
  }, 30_000);
});
