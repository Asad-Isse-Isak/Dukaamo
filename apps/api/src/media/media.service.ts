import { randomUUID } from 'node:crypto';
import { subject } from '@casl/ability';
import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type {
  AuthPortal,
  MediaAccessUrlResponse,
  MediaAssetDto,
  MediaConfigStatusDto,
  MediaPurpose as SharedMediaPurpose,
  PaginatedResponse,
  UploadSignatureResponse,
} from '@dukaamo/types';
import {
  BackgroundJobStatus,
  MediaAccessMode,
  MediaAssetStatus,
  MediaPurpose,
  MediaResourceType,
  Prisma,
  VerificationStatus,
  type MediaAsset,
} from '@prisma/client';
import { buildPaginationMeta } from '../common/pagination.dto';
import { PrismaService } from '../prisma/prisma.service';
import type { AppAbility } from '../rbac/casl-ability.factory';
import {
  buildCloudinaryPrivateDownloadUrl,
  buildCloudinaryPublicUrl,
  signCloudinaryParams,
  verifyCloudinaryUploadSignature,
} from './cloudinary-signing.util';
import type {
  ConfirmMediaUploadDto,
  CreateUploadSignatureDto,
  ListMediaAssetsQueryDto,
} from './dto/media.dto';
import { MEDIA_CLEANUP_QUEUE, type MediaCleanupJobPayload } from './media-cleanup.processor';

export type MediaActorContext = {
  userId: string;
  accountType: string;
  portal: AuthPortal;
  ability: AppAbility;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type PurposePolicy = {
  accessMode: MediaAccessMode;
  maxBytes: number;
  allowedMimeTypes: readonly string[];
  allowedFormats: readonly string[];
  folderPrefix: string;
  requiresBusinessScope: boolean;
  requiresAdminAds: boolean;
};

const MIME_TO_EXTENSIONS: Record<string, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
};

const PURPOSE_POLICIES: Record<MediaPurpose, PurposePolicy> = {
  SHOP_LOGO: {
    accessMode: MediaAccessMode.PUBLIC,
    maxBytes: 3_145_728,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/shops/logos',
    requiresBusinessScope: true,
    requiresAdminAds: false,
  },
  SHOP_BANNER: {
    accessMode: MediaAccessMode.PUBLIC,
    maxBytes: 5_242_880,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/shops/banners',
    requiresBusinessScope: true,
    requiresAdminAds: false,
  },
  RESTAURANT_LOGO: {
    accessMode: MediaAccessMode.PUBLIC,
    maxBytes: 3_145_728,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/restaurants/logos',
    requiresBusinessScope: true,
    requiresAdminAds: false,
  },
  RESTAURANT_BANNER: {
    accessMode: MediaAccessMode.PUBLIC,
    maxBytes: 5_242_880,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/restaurants/banners',
    requiresBusinessScope: true,
    requiresAdminAds: false,
  },
  PRODUCT_IMAGE: {
    accessMode: MediaAccessMode.PUBLIC,
    maxBytes: 5_242_880,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/products',
    requiresBusinessScope: true,
    requiresAdminAds: false,
  },
  KYC_DOCUMENT: {
    accessMode: MediaAccessMode.AUTHENTICATED,
    maxBytes: 10_485_760,
    allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/kyc/private',
    requiresBusinessScope: false,
    requiresAdminAds: false,
  },
  CHAT_ATTACHMENT: {
    accessMode: MediaAccessMode.AUTHENTICATED,
    maxBytes: 8_388_608,
    allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/chat/private',
    requiresBusinessScope: false,
    requiresAdminAds: false,
  },
  AD_CREATIVE: {
    accessMode: MediaAccessMode.PUBLIC,
    maxBytes: 5_242_880,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/ads',
    requiresBusinessScope: false,
    requiresAdminAds: true,
  },
  AVATAR: {
    accessMode: MediaAccessMode.PUBLIC,
    maxBytes: 3_145_728,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    allowedFormats: ['jpg', 'jpeg', 'png', 'webp'],
    folderPrefix: 'dukaamo/avatars',
    requiresBusinessScope: false,
    requiresAdminAds: false,
  },
};

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @InjectQueue(MEDIA_CLEANUP_QUEUE) private readonly mediaQueue: Queue<MediaCleanupJobPayload>,
  ) {}

  private getCloudinaryCredentials(): {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
    privateUrlTtlSeconds: number;
  } {
    return {
      cloudName: (
        this.configService.get<string>('CLOUDINARY_CLOUD_NAME') ??
        process.env.CLOUDINARY_CLOUD_NAME ??
        ''
      ).trim(),
      apiKey: (
        this.configService.get<string>('CLOUDINARY_API_KEY') ??
        process.env.CLOUDINARY_API_KEY ??
        ''
      ).trim(),
      apiSecret: (
        this.configService.get<string>('CLOUDINARY_API_SECRET') ??
        process.env.CLOUDINARY_API_SECRET ??
        ''
      ).trim(),
      privateUrlTtlSeconds: Number(
        this.configService.get<number>('CLOUDINARY_PRIVATE_URL_TTL_SECONDS') ?? 120,
      ),
    };
  }

  private requireCloudinaryCredentials() {
    const creds = this.getCloudinaryCredentials();
    if (!creds.cloudName || !creds.apiKey || !creds.apiSecret) {
      throw new ServiceUnavailableException({
        code: 'CLOUDINARY_NOT_CONFIGURED',
        message: 'Cloudinary credentials are not configured in the server environment',
      });
    }
    return creds;
  }

  private toDto(asset: MediaAsset): MediaAssetDto {
    return {
      id: asset.id,
      ownerUserId: asset.ownerUserId,
      businessId: asset.businessId,
      purpose: asset.purpose as SharedMediaPurpose,
      accessMode: asset.accessMode,
      resourceType: asset.resourceType === MediaResourceType.RAW ? 'raw' : 'image',
      publicId: asset.publicId,
      assetKey: asset.assetKey,
      fileName: asset.fileName,
      mimeType: asset.mimeType,
      byteSize: asset.byteSize,
      width: asset.width,
      height: asset.height,
      format: asset.format,
      cloudinaryVersion: asset.cloudinaryVersion,
      secureUrl: asset.accessMode === MediaAccessMode.PUBLIC ? asset.secureUrl : null,
      status: asset.status,
      createdAt: asset.createdAt.toISOString(),
      updatedAt: asset.updatedAt.toISOString(),
    };
  }

  getConfigStatus(): MediaConfigStatusDto {
    const creds = this.getCloudinaryCredentials();
    return {
      configured: Boolean(creds.cloudName && creds.apiKey && creds.apiSecret),
      maxPublicBytes: PURPOSE_POLICIES.SHOP_BANNER.maxBytes,
      maxPrivateDocumentBytes: PURPOSE_POLICIES.KYC_DOCUMENT.maxBytes,
    };
  }

  private validateFileMetadata(
    purpose: MediaPurpose,
    fileName: string,
    mimeType: string,
    byteSize: number,
  ): PurposePolicy {
    const policy = PURPOSE_POLICIES[purpose];
    const normalizedMime = mimeType.trim().toLowerCase();

    if (!policy.allowedMimeTypes.includes(normalizedMime)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: `MIME type ${mimeType} is not allowed for ${purpose}`,
      });
    }

    const ext = fileName.trim().toLowerCase().split('.').pop() ?? '';
    const validExts = MIME_TO_EXTENSIONS[normalizedMime] ?? [];
    if (!validExts.includes(ext)) {
      throw new BadRequestException({
        code: 'FILENAME_EXTENSION_MISMATCH',
        message: `File extension .${ext} does not match MIME type ${normalizedMime}`,
      });
    }

    if (byteSize > policy.maxBytes) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `File exceeds maximum size of ${policy.maxBytes} bytes for ${purpose}`,
      });
    }

    return policy;
  }

  async createUploadSignature(
    actor: MediaActorContext,
    dto: CreateUploadSignatureDto,
  ): Promise<UploadSignatureResponse> {
    const creds = this.requireCloudinaryCredentials();
    const purpose = dto.purpose as MediaPurpose;
    const policy = this.validateFileMetadata(purpose, dto.fileName, dto.mimeType, dto.byteSize);

    if (policy.requiresAdminAds) {
      if (actor.portal !== 'admin' || !actor.ability.can('manage', 'AdCampaign')) {
        throw new ForbiddenException({
          code: 'PERMISSION_DENIED',
          message: 'Ad creative uploads require Admin Portal ads.manage permission',
        });
      }
    } else if (actor.portal !== 'marketplace') {
      throw new ForbiddenException({
        code: 'PORTAL_SCOPE_DENIED',
        message: 'Marketplace media uploads must be initiated from marketplace sessions',
      });
    }

    let resolvedBusinessId: string | null = null;
    if (policy.requiresBusinessScope) {
      if (!dto.businessId) {
        throw new BadRequestException({
          code: 'BUSINESS_ID_REQUIRED',
          message: `businessId is required when uploading ${purpose}`,
        });
      }
      const canManageBusiness =
        actor.ability.can('manage', subject('Business', { id: dto.businessId })) ||
        actor.ability.can('create', subject('Product', { businessId: dto.businessId }));

      if (!canManageBusiness) {
        throw new ForbiddenException({
          code: 'PERMISSION_DENIED',
          message: 'You do not have permission to upload media for this business',
        });
      }

      const business = await this.prisma.business.findUnique({ where: { id: dto.businessId } });
      if (!business) {
        throw new NotFoundException({
          code: 'BUSINESS_NOT_FOUND',
          message: 'Business was not found',
        });
      }
      resolvedBusinessId = business.id;
    }

    let resolvedApplicationId: string | null = null;
    if (dto.applicationId) {
      const app = await this.prisma.sellerApplication.findFirst({
        where: { id: dto.applicationId, applicantUserId: actor.userId },
      });
      if (!app) {
        throw new NotFoundException({
          code: 'SELLER_APPLICATION_NOT_FOUND',
          message: 'Seller application was not found for this account',
        });
      }
      resolvedApplicationId = app.id;
    }

    const assetId = randomUUID();
    const resourceTypeEnum =
      dto.mimeType.trim().toLowerCase() === 'application/pdf'
        ? MediaResourceType.RAW
        : MediaResourceType.IMAGE;
    const resourceTypeLower: 'image' | 'raw' =
      resourceTypeEnum === MediaResourceType.RAW ? 'raw' : 'image';
    const deliveryType: 'upload' | 'authenticated' =
      policy.accessMode === MediaAccessMode.AUTHENTICATED ? 'authenticated' : 'upload';

    const scopeSegment = resolvedBusinessId ?? resolvedApplicationId ?? actor.userId;
    const folder = `${policy.folderPrefix}/${scopeSegment}`;
    const publicIdSegment = assetId;
    const fullPublicId = `${folder}/${publicIdSegment}`;
    const timestamp = Math.floor(Date.now() / 1000);

    const signableParams = {
      folder,
      public_id: publicIdSegment,
      timestamp,
      type: deliveryType,
      ...(resourceTypeLower === 'image'
        ? { allowed_formats: policy.allowedFormats.join(',') }
        : {}),
    };
    const signature = signCloudinaryParams(signableParams, creds.apiSecret);

    const created = await this.prisma.mediaAsset.create({
      data: {
        id: assetId,
        ownerUserId: actor.userId,
        businessId: resolvedBusinessId,
        applicationId: resolvedApplicationId,
        purpose,
        accessMode: policy.accessMode,
        resourceType: resourceTypeEnum,
        provider: 'cloudinary',
        publicId: fullPublicId,
        assetKey: fullPublicId,
        fileName: dto.fileName.trim(),
        mimeType: dto.mimeType.trim().toLowerCase(),
        byteSize: dto.byteSize,
        status: MediaAssetStatus.PENDING,
      },
    });

    return {
      assetId: created.id,
      assetKey: created.assetKey,
      uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(creds.cloudName)}/${resourceTypeLower}/upload`,
      cloudName: creds.cloudName,
      apiKey: creds.apiKey,
      signature,
      timestamp,
      folder,
      publicId: publicIdSegment,
      resourceType: resourceTypeLower,
      deliveryType,
      accessMode: created.accessMode,
      allowedFormats: [...policy.allowedFormats],
      maxBytes: policy.maxBytes,
    };
  }

  async confirmUpload(
    actor: MediaActorContext,
    assetId: string,
    dto: ConfirmMediaUploadDto,
  ): Promise<MediaAssetDto> {
    const creds = this.requireCloudinaryCredentials();
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });

    if (!asset) {
      throw new NotFoundException({
        code: 'MEDIA_ASSET_NOT_FOUND',
        message: 'Media asset was not found',
      });
    }

    if (asset.ownerUserId !== actor.userId) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not own this media asset',
      });
    }

    if (asset.status === MediaAssetStatus.DELETED) {
      throw new BadRequestException({
        code: 'MEDIA_ASSET_DELETED',
        message: 'Deleted media assets cannot be confirmed',
      });
    }

    const policy = PURPOSE_POLICIES[asset.purpose];
    const formatLower = dto.format.trim().toLowerCase();
    if (!policy.allowedFormats.includes(formatLower)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_MEDIA_FORMAT',
        message: `Format ${formatLower} is not allowed for ${asset.purpose}`,
      });
    }

    if (dto.byteSize > policy.maxBytes) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `Uploaded asset size exceeds limit of ${policy.maxBytes} bytes`,
      });
    }

    const validSignature = verifyCloudinaryUploadSignature(
      asset.publicId,
      dto.cloudinaryVersion,
      dto.cloudinarySignature,
      creds.apiSecret,
    );
    if (!validSignature) {
      throw new BadRequestException({
        code: 'INVALID_CLOUDINARY_SIGNATURE',
        message: 'Cloudinary upload response signature verification failed',
      });
    }

    const resourceTypeLower: 'image' | 'raw' =
      asset.resourceType === MediaResourceType.RAW ? 'raw' : 'image';

    const canonicalSecureUrl =
      asset.accessMode === MediaAccessMode.PUBLIC
        ? buildCloudinaryPublicUrl(
            creds.cloudName,
            asset.publicId,
            dto.cloudinaryVersion,
            resourceTypeLower,
          )
        : null;

    const updated = await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        cloudinaryVersion: dto.cloudinaryVersion,
        format: formatLower,
        byteSize: dto.byteSize,
        width: dto.width ?? null,
        height: dto.height ?? null,
        secureUrl: canonicalSecureUrl,
        status: MediaAssetStatus.READY,
        confirmedAt: new Date(),
      },
    });

    return this.toDto(updated);
  }

  async listMyAssets(
    userId: string,
    query: ListMediaAssetsQueryDto,
  ): Promise<PaginatedResponse<MediaAssetDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.MediaAssetWhereInput = {
      ownerUserId: userId,
      ...(query.purpose ? { purpose: query.purpose as MediaPurpose } : {}),
      ...(query.status
        ? { status: query.status as MediaAssetStatus }
        : { status: { not: MediaAssetStatus.DELETED } }),
    };

    const [items, total] = await Promise.all([
      this.prisma.mediaAsset.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.mediaAsset.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toDto(item)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getAccessUrl(actor: MediaActorContext, assetId: string): Promise<MediaAccessUrlResponse> {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: assetId } });

    if (!asset || asset.status === MediaAssetStatus.DELETED) {
      throw new NotFoundException({
        code: 'MEDIA_ASSET_NOT_FOUND',
        message: 'Media asset was not found',
      });
    }

    if (asset.status !== MediaAssetStatus.READY) {
      throw new BadRequestException({
        code: 'MEDIA_ASSET_NOT_READY',
        message: 'Media asset upload has not been confirmed yet',
      });
    }

    const isOwner = asset.ownerUserId === actor.userId;
    const isVerifiedKycAdmin =
      asset.purpose === MediaPurpose.KYC_DOCUMENT &&
      actor.portal === 'admin' &&
      actor.ability.can('read', subject('MediaAsset', { purpose: 'KYC_DOCUMENT' }));

    if (asset.accessMode === MediaAccessMode.AUTHENTICATED && !isOwner && !isVerifiedKycAdmin) {
      throw new ForbiddenException({
        code: 'PRIVATE_MEDIA_ACCESS_DENIED',
        message: 'You are not authorized to access this private media asset',
      });
    }

    if (asset.accessMode === MediaAccessMode.PUBLIC) {
      if (!asset.secureUrl) {
        throw new NotFoundException({
          code: 'MEDIA_URL_UNAVAILABLE',
          message: 'Public media URL is unavailable',
        });
      }
      return {
        assetId: asset.id,
        accessMode: asset.accessMode,
        url: asset.secureUrl,
        expiresAt: null,
      };
    }

    const creds = this.requireCloudinaryCredentials();
    const nowUnix = Math.floor(Date.now() / 1000);
    const expiresAtUnix = nowUnix + creds.privateUrlTtlSeconds;
    const resourceTypeLower: 'image' | 'raw' =
      asset.resourceType === MediaResourceType.RAW ? 'raw' : 'image';

    const signedUrl = buildCloudinaryPrivateDownloadUrl({
      cloudName: creds.cloudName,
      apiKey: creds.apiKey,
      apiSecret: creds.apiSecret,
      publicId: asset.publicId,
      resourceType: resourceTypeLower,
      format: asset.format,
      expiresAtUnix,
      timestampUnix: nowUnix,
    });

    if (isVerifiedKycAdmin) {
      await this.prisma.auditLog.create({
        data: {
          actorId: actor.userId,
          actorRole: actor.accountType,
          action: 'MEDIA_PRIVATE_URL_ISSUED',
          resource: 'media_assets',
          resourceId: asset.id,
          afterState: {
            purpose: asset.purpose,
            ownerUserId: asset.ownerUserId,
            expiresAtUnix,
          } as Prisma.InputJsonValue,
          ipAddress: actor.ipAddress,
          userAgent: actor.userAgent,
          correlationId: actor.correlationId,
        },
      });
    }

    return {
      assetId: asset.id,
      accessMode: asset.accessMode,
      url: signedUrl,
      expiresAt: new Date(expiresAtUnix * 1000).toISOString(),
    };
  }

  async deleteAsset(
    actor: MediaActorContext,
    assetId: string,
  ): Promise<{ deleted: true; queuedCleanup: boolean }> {
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { id: assetId },
      include: {
        documents: {
          include: {
            application: true,
          },
        },
      },
    });

    if (!asset || asset.status === MediaAssetStatus.DELETED) {
      throw new NotFoundException({
        code: 'MEDIA_ASSET_NOT_FOUND',
        message: 'Media asset was not found',
      });
    }

    if (asset.ownerUserId !== actor.userId) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not own this media asset',
      });
    }

    const lockedBySubmittedKyc = asset.documents.some(
      (doc) =>
        doc.application.status !== VerificationStatus.DRAFT &&
        doc.application.status !== VerificationStatus.MORE_INFO_REQUIRED,
    );
    if (lockedBySubmittedKyc) {
      throw new BadRequestException({
        code: 'MEDIA_LOCKED_BY_VERIFICATION',
        message: 'KYC documents attached to submitted or approved applications cannot be deleted',
      });
    }

    await this.prisma.mediaAsset.update({
      where: { id: asset.id },
      data: {
        status: MediaAssetStatus.DELETED,
        deletedAt: new Date(),
        secureUrl: null,
      },
    });

    const jobPayload: MediaCleanupJobPayload = {
      taskType: 'destroy-cloudinary-asset',
      assetId: asset.id,
      publicId: asset.publicId,
      resourceType: asset.resourceType === MediaResourceType.RAW ? 'raw' : 'image',
      deliveryType: asset.accessMode === MediaAccessMode.AUTHENTICATED ? 'authenticated' : 'upload',
      correlationId: actor.correlationId,
    };

    const job = await this.mediaQueue.add(jobPayload.taskType, jobPayload, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    });

    const jobId = String(job.id ?? randomUUID());
    await this.prisma.backgroundJobRecord
      .upsert({
        where: { queueName_jobId: { queueName: MEDIA_CLEANUP_QUEUE, jobId } },
        update: { status: BackgroundJobStatus.QUEUED },
        create: {
          queueName: MEDIA_CLEANUP_QUEUE,
          jobName: jobPayload.taskType,
          jobId,
          status: BackgroundJobStatus.QUEUED,
          payload: jobPayload as Prisma.InputJsonValue,
          correlationId: actor.correlationId ?? null,
        },
      })
      .catch(() => undefined);

    return { deleted: true, queuedCleanup: true };
  }
}
