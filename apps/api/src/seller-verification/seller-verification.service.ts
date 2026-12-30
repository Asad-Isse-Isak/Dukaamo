import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BusinessDocumentDto,
  BusinessSummaryDto,
  PaginatedResponse,
  SellerApplicationDto,
  VerificationHistoryDto,
} from '@dukaamo/types';
import {
  BusinessDocumentType,
  BusinessType,
  DocumentReviewStatus,
  MediaAccessMode,
  MediaAssetStatus,
  MediaPurpose,
  UserAccountType,
  VerificationStatus,
  type Business,
  type BusinessDocument,
  type SellerApplication,
  type VerificationHistory,
} from '@prisma/client';
import { normalizeEmail, normalizePhone } from '../auth/crypto.util';
import { invalidateUserSessionCache } from '../auth/auth.guard';
import { buildPaginationMeta } from '../common/pagination.dto';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import { invalidateUserAccessCache } from '../rbac/rbac.service';
import type {
  AdminListApplicationsQueryDto,
  AttachBusinessDocumentDto,
  CreateSellerApplicationDto,
  ReviewSellerApplicationDto,
  UpdateSellerApplicationDto,
} from './dto/seller-verification.dto';

export type VerificationAuditMeta = {
  actorId: string;
  actorRole: string;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type ApplicationWithRelations = SellerApplication & {
  documents: BusinessDocument[];
  history: VerificationHistory[];
  business: Business | null;
};

function slugifyName(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const suffix = randomBytes(3).toString('hex');
  return `${base || 'dukaamo-business'}-${suffix}`;
}

@Injectable()
export class SellerVerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformService: PlatformService,
  ) {}

  private toBusinessDto(business: Business): BusinessSummaryDto {
    return {
      id: business.id,
      ownerUserId: business.ownerUserId,
      legalName: business.legalName,
      displayName: business.displayName,
      slug: business.slug,
      businessType: business.businessType,
      verificationStatus: business.verificationStatus,
      region: business.region,
      city: business.city,
      isPubliclyActive: business.isPubliclyActive,
      approvedAt: business.approvedAt?.toISOString() ?? null,
    };
  }

  private toDocumentDto(doc: BusinessDocument): BusinessDocumentDto {
    return {
      id: doc.id,
      documentType: doc.documentType,
      storageProvider: doc.storageProvider,
      privateAssetKey: doc.privateAssetKey,
      mediaAssetId: doc.mediaAssetId ?? null,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      byteSize: doc.byteSize,
      reviewStatus: doc.reviewStatus,
      reviewNote: doc.reviewNote,
      createdAt: doc.createdAt.toISOString(),
    };
  }

  private toHistoryDto(entry: VerificationHistory): VerificationHistoryDto {
    return {
      id: entry.id,
      actorUserId: entry.actorUserId,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      note: entry.note,
      createdAt: entry.createdAt.toISOString(),
    };
  }

  private toApplicationDto(app: ApplicationWithRelations): SellerApplicationDto {
    return {
      id: app.id,
      applicantUserId: app.applicantUserId,
      businessId: app.businessId,
      businessName: app.businessName,
      legalName: app.legalName,
      businessType: app.businessType,
      contactPhone: app.contactPhone,
      contactEmail: app.contactEmail,
      region: app.region,
      city: app.city,
      district: app.district,
      addressLine: app.addressLine,
      taxIdOrLicenseNo: app.taxIdOrLicenseNo,
      description: app.description,
      payoutChannel: app.payoutChannel as SellerApplicationDto['payoutChannel'],
      payoutAccountMasked: app.payoutAccountMasked,
      status: app.status,
      submittedAt: app.submittedAt?.toISOString() ?? null,
      reviewedAt: app.reviewedAt?.toISOString() ?? null,
      reviewNotes: app.reviewNotes,
      rejectionReason: app.rejectionReason,
      createdAt: app.createdAt.toISOString(),
      updatedAt: app.updatedAt.toISOString(),
      documents: app.documents.map((doc) => this.toDocumentDto(doc)),
      history: app.history.map((item) => this.toHistoryDto(item)),
      business: app.business ? this.toBusinessDto(app.business) : null,
    };
  }

  async listMyApplications(userId: string): Promise<SellerApplicationDto[]> {
    const rows = await this.prisma.sellerApplication.findMany({
      where: { applicantUserId: userId },
      include: {
        documents: true,
        history: { orderBy: { createdAt: 'desc' } },
        business: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => this.toApplicationDto(row));
  }

  async createDraftApplication(
    userId: string,
    dto: CreateSellerApplicationDto,
  ): Promise<SellerApplicationDto> {
    const activeExisting = await this.prisma.sellerApplication.findFirst({
      where: {
        applicantUserId: userId,
        status: {
          in: [
            VerificationStatus.DRAFT,
            VerificationStatus.SUBMITTED,
            VerificationStatus.UNDER_REVIEW,
            VerificationStatus.MORE_INFO_REQUIRED,
          ],
        },
      },
    });

    if (activeExisting) {
      throw new ConflictException({
        code: 'ACTIVE_APPLICATION_EXISTS',
        message: 'You already have an active or pending seller application',
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const app = await tx.sellerApplication.create({
        data: {
          applicantUserId: userId,
          businessName: dto.businessName.trim(),
          legalName: dto.legalName.trim(),
          businessType: dto.businessType as BusinessType,
          contactPhone: normalizePhone(dto.contactPhone),
          contactEmail: dto.contactEmail ? normalizeEmail(dto.contactEmail) : null,
          region: dto.region.trim(),
          city: dto.city.trim(),
          district: dto.district?.trim() || null,
          addressLine: dto.addressLine.trim(),
          taxIdOrLicenseNo: dto.taxIdOrLicenseNo?.trim() || null,
          description: dto.description?.trim() || null,
          payoutChannel: dto.payoutChannel ?? 'WAAFIPAY',
          payoutAccountMasked: dto.payoutAccountMasked?.trim() || null,
          status: VerificationStatus.DRAFT,
        },
      });

      await tx.verificationHistory.create({
        data: {
          applicationId: app.id,
          actorUserId: userId,
          fromStatus: null,
          toStatus: VerificationStatus.DRAFT,
          note: 'Application draft created',
        },
      });

      return tx.sellerApplication.findUniqueOrThrow({
        where: { id: app.id },
        include: { documents: true, history: true, business: true },
      });
    });

    return this.toApplicationDto(created);
  }

  async updateMyApplication(
    userId: string,
    applicationId: string,
    dto: UpdateSellerApplicationDto,
  ): Promise<SellerApplicationDto> {
    const existing = await this.prisma.sellerApplication.findFirst({
      where: { id: applicationId, applicantUserId: userId },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'SELLER_APPLICATION_NOT_FOUND',
        message: 'Seller application was not found',
      });
    }

    if (
      existing.status !== VerificationStatus.DRAFT &&
      existing.status !== VerificationStatus.MORE_INFO_REQUIRED
    ) {
      throw new BadRequestException({
        code: 'APPLICATION_LOCKED',
        message: `Applications in ${existing.status} status cannot be edited by applicant`,
      });
    }

    const updated = await this.prisma.sellerApplication.update({
      where: { id: applicationId },
      data: {
        ...(dto.businessName !== undefined ? { businessName: dto.businessName.trim() } : {}),
        ...(dto.legalName !== undefined ? { legalName: dto.legalName.trim() } : {}),
        ...(dto.businessType !== undefined ? { businessType: dto.businessType as BusinessType } : {}),
        ...(dto.contactPhone !== undefined ? { contactPhone: normalizePhone(dto.contactPhone) } : {}),
        ...(dto.contactEmail !== undefined ? { contactEmail: dto.contactEmail ? normalizeEmail(dto.contactEmail) : null } : {}),
        ...(dto.region !== undefined ? { region: dto.region.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.district !== undefined ? { district: dto.district.trim() || null } : {}),
        ...(dto.addressLine !== undefined ? { addressLine: dto.addressLine.trim() } : {}),
        ...(dto.taxIdOrLicenseNo !== undefined ? { taxIdOrLicenseNo: dto.taxIdOrLicenseNo.trim() || null } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.payoutChannel !== undefined ? { payoutChannel: dto.payoutChannel } : {}),
        ...(dto.payoutAccountMasked !== undefined ? { payoutAccountMasked: dto.payoutAccountMasked.trim() || null } : {}),
      },
      include: { documents: true, history: true, business: true },
    });

    return this.toApplicationDto(updated);
  }

  async attachDocument(
    userId: string,
    applicationId: string,
    dto: AttachBusinessDocumentDto,
  ): Promise<BusinessDocumentDto> {
    const application = await this.prisma.sellerApplication.findFirst({
      where: { id: applicationId, applicantUserId: userId },
      include: { documents: true },
    });

    if (!application) {
      throw new NotFoundException({
        code: 'SELLER_APPLICATION_NOT_FOUND',
        message: 'Seller application was not found',
      });
    }

    if (
      application.status !== VerificationStatus.DRAFT &&
      application.status !== VerificationStatus.MORE_INFO_REQUIRED
    ) {
      throw new BadRequestException({
        code: 'APPLICATION_LOCKED',
        message: 'KYC documents can only be attached when application is DRAFT or MORE_INFO_REQUIRED',
      });
    }

    if (application.documents.length >= 10) {
      throw new BadRequestException({
        code: 'DOCUMENT_LIMIT_REACHED',
        message: 'Maximum of 10 KYC documents allowed per application',
      });
    }

    let storageProvider = 'private_kyc_ref';
    let privateAssetKey = dto.privateAssetKey.trim();
    let mediaAssetId: string | null = null;
    let fileName = dto.fileName.trim();
    let mimeType = dto.mimeType;
    let byteSize = dto.byteSize;

    if (dto.mediaAssetId) {
      const asset = await this.prisma.mediaAsset.findUnique({
        where: { id: dto.mediaAssetId },
      });
      if (!asset || asset.ownerUserId !== userId) {
        throw new NotFoundException({
          code: 'MEDIA_ASSET_NOT_FOUND',
          message: 'Uploaded KYC media asset was not found for this account',
        });
      }
      if (
        asset.purpose !== MediaPurpose.KYC_DOCUMENT ||
        asset.accessMode !== MediaAccessMode.AUTHENTICATED
      ) {
        throw new BadRequestException({
          code: 'PRIVATE_KYC_MEDIA_REQUIRED',
          message: 'Seller verification documents must use authenticated KYC_DOCUMENT media',
        });
      }
      if (asset.status !== MediaAssetStatus.READY) {
        throw new BadRequestException({
          code: 'MEDIA_ASSET_NOT_READY',
          message: 'KYC media upload must be confirmed before attaching',
        });
      }
      storageProvider = 'cloudinary';
      privateAssetKey = asset.assetKey;
      mediaAssetId = asset.id;
      fileName = asset.fileName;
      mimeType = asset.mimeType;
      byteSize = asset.byteSize;
    }

    const doc = await this.prisma.businessDocument.create({
      data: {
        applicationId: application.id,
        uploadedByUserId: userId,
        documentType: dto.documentType as BusinessDocumentType,
        storageProvider,
        privateAssetKey,
        mediaAssetId,
        fileName,
        mimeType,
        byteSize,
        reviewStatus: DocumentReviewStatus.PENDING,
      },
    });

    return this.toDocumentDto(doc);
  }

  async deleteDocument(
    userId: string,
    applicationId: string,
    documentId: string,
  ): Promise<{ deleted: true }> {
    const application = await this.prisma.sellerApplication.findFirst({
      where: { id: applicationId, applicantUserId: userId },
    });
    if (!application) {
      throw new NotFoundException({
        code: 'SELLER_APPLICATION_NOT_FOUND',
        message: 'Seller application was not found',
      });
    }

    if (
      application.status !== VerificationStatus.DRAFT &&
      application.status !== VerificationStatus.MORE_INFO_REQUIRED
    ) {
      throw new BadRequestException({
        code: 'APPLICATION_LOCKED',
        message: 'Documents cannot be removed after submission',
      });
    }

    const removed = await this.prisma.businessDocument.deleteMany({
      where: {
        id: documentId,
        applicationId,
        uploadedByUserId: userId,
      },
    });

    if (removed.count === 0) {
      throw new NotFoundException({
        code: 'DOCUMENT_NOT_FOUND',
        message: 'Business document was not found',
      });
    }

    return { deleted: true };
  }

  async submitApplication(userId: string, applicationId: string): Promise<SellerApplicationDto> {
    const application = await this.prisma.sellerApplication.findFirst({
      where: { id: applicationId, applicantUserId: userId },
      include: { documents: true },
    });

    if (!application) {
      throw new NotFoundException({
        code: 'SELLER_APPLICATION_NOT_FOUND',
        message: 'Seller application was not found',
      });
    }

    if (
      application.status !== VerificationStatus.DRAFT &&
      application.status !== VerificationStatus.MORE_INFO_REQUIRED
    ) {
      throw new BadRequestException({
        code: 'INVALID_STATUS_TRANSITION',
        message: `Cannot submit application from ${application.status} status`,
      });
    }

    if (application.documents.length === 0) {
      throw new BadRequestException({
        code: 'KYC_DOCUMENTS_REQUIRED',
        message: 'Please upload your Business License before submitting your application',
      });
    }

    const submitted = await this.prisma.$transaction(async (tx) => {
      await tx.sellerApplication.update({
        where: { id: applicationId },
        data: {
          status: VerificationStatus.SUBMITTED,
          submittedAt: new Date(),
          rejectionReason: null,
        },
      });

      await tx.verificationHistory.create({
        data: {
          applicationId,
          actorUserId: userId,
          fromStatus: application.status,
          toStatus: VerificationStatus.SUBMITTED,
          note: 'Application submitted for admin verification',
        },
      });

      return tx.sellerApplication.findUniqueOrThrow({
        where: { id: applicationId },
        include: { documents: true, history: true, business: true },
      });
    });

    return this.toApplicationDto(submitted);
  }

  async adminListApplications(
    query: AdminListApplicationsQueryDto,
  ): Promise<PaginatedResponse<SellerApplicationDto>> {
    const where = query.status
      ? { status: query.status as VerificationStatus }
      : {};
    const skip = (query.page - 1) * query.limit;

    const [items, total] = await Promise.all([
      this.prisma.sellerApplication.findMany({
        where,
        include: {
          documents: true,
          history: { orderBy: { createdAt: 'desc' } },
          business: true,
        },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.sellerApplication.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toApplicationDto(item)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async adminGetApplication(applicationId: string): Promise<SellerApplicationDto> {
    const row = await this.prisma.sellerApplication.findUnique({
      where: { id: applicationId },
      include: {
        documents: true,
        history: { orderBy: { createdAt: 'desc' } },
        business: true,
      },
    });
    if (!row) {
      throw new NotFoundException({
        code: 'SELLER_APPLICATION_NOT_FOUND',
        message: 'Seller application was not found',
      });
    }
    return this.toApplicationDto(row);
  }

  async adminReviewApplication(
    applicationId: string,
    dto: ReviewSellerApplicationDto,
    audit: VerificationAuditMeta,
  ): Promise<SellerApplicationDto> {
    const application = await this.prisma.sellerApplication.findUnique({
      where: { id: applicationId },
      include: { documents: true, business: true },
    });

    if (!application) {
      throw new NotFoundException({
        code: 'SELLER_APPLICATION_NOT_FOUND',
        message: 'Seller application was not found',
      });
    }

    const fromStatus = application.status;
    let toStatus: VerificationStatus;

    switch (dto.decision) {
      case 'START_REVIEW':
        if (fromStatus !== VerificationStatus.SUBMITTED) {
          throw new BadRequestException({
            code: 'INVALID_STATUS_TRANSITION',
            message: 'Can only start review on SUBMITTED applications',
          });
        }
        toStatus = VerificationStatus.UNDER_REVIEW;
        break;
      case 'REQUEST_MORE_INFO':
        if (
          fromStatus !== VerificationStatus.SUBMITTED &&
          fromStatus !== VerificationStatus.UNDER_REVIEW
        ) {
          throw new BadRequestException({
            code: 'INVALID_STATUS_TRANSITION',
            message: 'Can only request more information during SUBMITTED or UNDER_REVIEW',
          });
        }
        if (!dto.note?.trim()) {
          throw new BadRequestException({
            code: 'REVIEW_NOTE_REQUIRED',
            message: 'A note describing requested information is required',
          });
        }
        toStatus = VerificationStatus.MORE_INFO_REQUIRED;
        break;
      case 'APPROVE':
        if (
          fromStatus !== VerificationStatus.SUBMITTED &&
          fromStatus !== VerificationStatus.UNDER_REVIEW &&
          fromStatus !== VerificationStatus.MORE_INFO_REQUIRED
        ) {
          throw new BadRequestException({
            code: 'INVALID_STATUS_TRANSITION',
            message: `Cannot approve application in ${fromStatus} status`,
          });
        }
        toStatus = VerificationStatus.APPROVED;
        break;
      case 'REJECT':
        if (
          fromStatus !== VerificationStatus.SUBMITTED &&
          fromStatus !== VerificationStatus.UNDER_REVIEW &&
          fromStatus !== VerificationStatus.MORE_INFO_REQUIRED
        ) {
          throw new BadRequestException({
            code: 'INVALID_STATUS_TRANSITION',
            message: `Cannot reject application in ${fromStatus} status`,
          });
        }
        if (!dto.rejectionReason?.trim()) {
          throw new BadRequestException({
            code: 'REJECTION_REASON_REQUIRED',
            message: 'A rejection reason is required when rejecting an application',
          });
        }
        toStatus = VerificationStatus.REJECTED;
        break;
      case 'SUSPEND':
        if (fromStatus !== VerificationStatus.APPROVED) {
          throw new BadRequestException({
            code: 'INVALID_STATUS_TRANSITION',
            message: 'Only APPROVED seller businesses can be suspended',
          });
        }
        toStatus = VerificationStatus.SUSPENDED;
        break;
      case 'REINSTATE':
        if (fromStatus !== VerificationStatus.SUSPENDED) {
          throw new BadRequestException({
            code: 'INVALID_STATUS_TRANSITION',
            message: 'Only SUSPENDED seller businesses can be reinstated',
          });
        }
        toStatus = VerificationStatus.APPROVED;
        break;
      default:
        throw new BadRequestException({
          code: 'INVALID_DECISION',
          message: 'Unsupported verification decision',
        });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let businessId = application.businessId;

      if (toStatus === VerificationStatus.APPROVED) {
        if (!businessId) {
          const business = await tx.business.create({
            data: {
              ownerUserId: application.applicantUserId,
              legalName: application.legalName,
              displayName: application.businessName,
              slug: slugifyName(application.businessName),
              businessType: application.businessType,
              verificationStatus: VerificationStatus.APPROVED,
              contactPhone: application.contactPhone,
              contactEmail: application.contactEmail,
              region: application.region,
              city: application.city,
              isPubliclyActive: true,
              approvedAt: new Date(),
            },
          });
          businessId = business.id;
        } else {
          await tx.business.update({
            where: { id: businessId },
            data: {
              verificationStatus: VerificationStatus.APPROVED,
              isPubliclyActive: true,
              approvedAt: new Date(),
            },
          });
        }

        await tx.businessDocument.updateMany({
          where: { applicationId },
          data: { reviewStatus: DocumentReviewStatus.APPROVED },
        });

        const applicant = await tx.user.findUnique({
          where: { id: application.applicantUserId },
        });
        if (applicant && applicant.accountType === UserAccountType.CUSTOMER) {
          await tx.user.update({
            where: { id: applicant.id },
            data: { accountType: UserAccountType.SELLER },
          });
        }

        const ownerRole = await tx.role.findUnique({ where: { code: 'SELLER_OWNER' } });
        if (ownerRole) {
          const existingScoped = await tx.userRole.findFirst({
            where: {
              userId: application.applicantUserId,
              roleId: ownerRole.id,
              businessId,
            },
          });
          if (!existingScoped) {
            await tx.userRole.create({
              data: {
                userId: application.applicantUserId,
                roleId: ownerRole.id,
                businessId,
                assignedBy: audit.actorId,
              },
            });
          }
        }
      } else if (toStatus === VerificationStatus.SUSPENDED && businessId) {
        await tx.business.update({
          where: { id: businessId },
          data: {
            verificationStatus: VerificationStatus.SUSPENDED,
            isPubliclyActive: false,
          },
        });
      } else if (toStatus === VerificationStatus.REJECTED) {
        await tx.businessDocument.updateMany({
          where: { applicationId },
          data: {
            reviewStatus: DocumentReviewStatus.REJECTED,
            reviewNote: dto.rejectionReason?.trim() ?? null,
          },
        });
      }

      await tx.sellerApplication.update({
        where: { id: applicationId },
        data: {
          status: toStatus,
          businessId,
          reviewedByUserId: audit.actorId,
          reviewedAt: new Date(),
          ...(dto.note !== undefined ? { reviewNotes: dto.note.trim() || null } : {}),
          ...(dto.rejectionReason !== undefined
            ? { rejectionReason: dto.rejectionReason.trim() || null }
            : {}),
        },
      });

      await tx.verificationHistory.create({
        data: {
          applicationId,
          actorUserId: audit.actorId,
          fromStatus,
          toStatus,
          note: dto.rejectionReason?.trim() ?? dto.note?.trim() ?? null,
        },
      });

      return tx.sellerApplication.findUniqueOrThrow({
        where: { id: applicationId },
        include: {
          documents: true,
          history: { orderBy: { createdAt: 'desc' } },
          business: true,
        },
      });
    });

    invalidateUserAccessCache(application.applicantUserId);
    invalidateUserSessionCache(application.applicantUserId);

    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: `SELLER_APPLICATION_${dto.decision}`,
        resource: 'seller_applications',
        resourceId: applicationId,
        beforeState: { status: fromStatus, businessId: application.businessId },
        afterState: { status: toStatus, businessId: updated.businessId },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return this.toApplicationDto(updated);
  }
}
