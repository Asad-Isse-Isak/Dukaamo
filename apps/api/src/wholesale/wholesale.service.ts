import { subject } from '@casl/ability';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  PaginatedResponse,
  ProductQuoteDto,
  ProductSummaryDto,
  RfqQuotationDto,
  RfqRequestDto,
  SupplierDetailDto,
  SupplierSummaryDto,
} from '@dukaamo/types';
import {
  ProductStatus,
  QuotationStatus,
  RfqStatus,
  VerificationStatus,
  type Business,
  type Prisma,
  type Product,
  type ProductVariant,
  type RfqQuotation,
  type RfqRequest,
  type ShopProfile,
} from '@prisma/client';
import { CatalogService } from '../catalog/catalog.service';
import { PricingEngine } from '../catalog/pricing.engine';
import { buildPaginationMeta } from '../common/pagination.dto';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AppAbility } from '../rbac/casl-ability.factory';
import type {
  BuyerRfqQueryDto,
  CreateQuotationDto,
  CreateRfqDto,
  ProductQuoteInputDto,
  SupplierProductsQueryDto,
  SupplierRfqQueryDto,
  SuppliersQueryDto,
  UpdateQuotationStatusDto,
  UpdateRfqStatusDto,
} from './dto/wholesale.dto';

export type WholesaleAuditMeta = {
  actorId: string;
  actorRole: string;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type ProductWithQuoteRelations = Product & {
  variants?: ProductVariant[];
  business?: Business | null;
};

type BusinessWithShop = Business & { shopProfile?: ShopProfile | null };

type RfqWithRelations = RfqRequest & {
  supplier?: Business | null;
  product?: Product | null;
  variant?: ProductVariant | null;
  quotations?: RfqQuotation[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class WholesaleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformService: PlatformService,
    private readonly catalogService: CatalogService,
    private readonly pricingEngine: PricingEngine,
  ) {}

  // ───────────────────────────── Shared helpers ─────────────────────────────

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private decimalToNumber(value: Prisma.Decimal | number | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    return Number(value);
  }

  private isBusinessPublic(business: Business | null | undefined): boolean {
    return Boolean(
      business &&
        business.verificationStatus === VerificationStatus.APPROVED &&
        business.isPubliclyActive,
    );
  }

  private resolveOwnedBusinessIds(scopedBusinessIds: string[]): string[] {
    return Array.from(new Set(scopedBusinessIds.filter(Boolean)));
  }

  private rfqInclude(): Prisma.RfqRequestInclude {
    return {
      supplier: true,
      product: true,
      variant: true,
      quotations: { orderBy: { createdAt: 'asc' } },
    };
  }

  // ───────────────────────────── Server-side pricing ─────────────────────────────

  async quoteProduct(productId: string, dto: ProductQuoteInputDto): Promise<ProductQuoteDto> {
    const product = (await this.prisma.product.findUnique({
      where: { id: productId },
      include: { variants: true, business: true },
    })) as ProductWithQuoteRelations | null;

    if (
      !product ||
      product.status !== ProductStatus.PUBLISHED ||
      !this.isBusinessPublic(product.business)
    ) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Published product was not found',
      });
    }

    return this.pricingEngine.buildQuote(product, dto.channel, dto.quantity, dto.variantId ?? null);
  }

  // ───────────────────────────── Supplier directory ─────────────────────────────

  private async buildSupplierSummaries(rows: BusinessWithShop[]): Promise<SupplierSummaryDto[]> {
    const ids = rows.map((row) => row.id);
    if (ids.length === 0) return [];

    const products = await this.prisma.product.findMany({
      where: { businessId: { in: ids }, status: ProductStatus.PUBLISHED },
      select: { businessId: true, supportsWholesale: true, ratingAvg: true },
    });

    const stats = new Map<
      string,
      { productCount: number; wholesaleProductCount: number; ratingSum: number; ratingCount: number }
    >();
    for (const product of products) {
      const entry =
        stats.get(product.businessId) ??
        { productCount: 0, wholesaleProductCount: 0, ratingSum: 0, ratingCount: 0 };
      entry.productCount += 1;
      if (product.supportsWholesale) entry.wholesaleProductCount += 1;
      const rating = Number(product.ratingAvg ?? 0);
      if (rating > 0) {
        entry.ratingSum += rating;
        entry.ratingCount += 1;
      }
      stats.set(product.businessId, entry);
    }

    return rows.map((business) => {
      const shop = business.shopProfile ?? null;
      const entry = stats.get(business.id);
      return {
        businessId: business.id,
        displayName: business.displayName,
        slug: shop?.slug ?? business.slug,
        region: business.region,
        city: business.city,
        businessType: business.businessType,
        isVerified: business.verificationStatus === VerificationStatus.APPROVED,
        supportsRetail: shop?.supportsRetail ?? false,
        supportsWholesale: shop?.supportsWholesale ?? false,
        productCount: entry?.productCount ?? 0,
        wholesaleProductCount: entry?.wholesaleProductCount ?? 0,
        ratingAvg:
          entry && entry.ratingCount > 0 ? this.round2(entry.ratingSum / entry.ratingCount) : 0,
        primaryImageAssetKey: shop?.logoAssetKey ?? null,
      };
    });
  }

  async listSuppliers(query: SuppliersQueryDto): Promise<PaginatedResponse<SupplierSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const search = query.search?.trim();
    const where: Prisma.BusinessWhereInput = {
      verificationStatus: VerificationStatus.APPROVED,
      isPubliclyActive: true,
      shopProfile: {
        isPublished: true,
        ...(query.channel === 'wholesale'
          ? { supportsWholesale: true }
          : query.channel === 'retail'
            ? { supportsRetail: true }
            : {}),
      },
      ...(query.region ? { region: query.region.trim() } : {}),
      ...(query.city ? { city: query.city.trim() } : {}),
      ...(search
        ? {
            OR: [
              { displayName: { contains: search, mode: 'insensitive' } },
              { legalName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.business.findMany({
        where,
        include: { shopProfile: true },
        orderBy: { approvedAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.business.count({ where }),
    ]);

    return {
      items: await this.buildSupplierSummaries(items as BusinessWithShop[]),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  private async requirePublicSupplier(slug: string): Promise<BusinessWithShop> {
    const shop = (await this.prisma.shopProfile.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      include: { business: true },
    })) as (ShopProfile & { business: Business }) | null;

    if (!shop || !shop.isPublished || !this.isBusinessPublic(shop.business)) {
      throw new NotFoundException({
        code: 'SUPPLIER_NOT_FOUND',
        message: 'Verified supplier was not found',
      });
    }
    return { ...shop.business, shopProfile: shop };
  }

  async getSupplierBySlug(slug: string): Promise<SupplierDetailDto> {
    const business = await this.requirePublicSupplier(slug);
    const [summary] = await this.buildSupplierSummaries([business]);

    const wholesaleProducts = await this.prisma.product.findMany({
      where: {
        businessId: business.id,
        status: ProductStatus.PUBLISHED,
        supportsWholesale: true,
        wholesaleMinQty: { not: null },
      },
      select: { wholesaleMinQty: true },
    });
    const minQtys = wholesaleProducts
      .map((product) => product.wholesaleMinQty)
      .filter((value): value is number => typeof value === 'number');
    const shop = business.shopProfile ?? null;

    return {
      ...summary,
      tagline: shop?.tagline ?? null,
      description: shop?.description ?? null,
      contactPhone: business.contactPhone,
      contactEmail: business.contactEmail,
      wholesaleMinQty: minQtys.length ? Math.min(...minQtys) : null,
    };
  }

  async listSupplierProducts(
    slug: string,
    query: SupplierProductsQueryDto,
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    const business = await this.requirePublicSupplier(slug);
    return this.catalogService.listBusinessPublicProducts(business.id, {
      page: query.page,
      limit: query.limit,
      sortOrder: query.sortOrder,
      channel: query.channel,
    });
  }

  // ───────────────────────────── RFQ lifecycle (buyer) ─────────────────────────────

  private async loadRfq(rfqId: string): Promise<RfqWithRelations> {
    const rfq = (await this.prisma.rfqRequest.findUnique({
      where: { id: rfqId },
      include: this.rfqInclude(),
    })) as RfqWithRelations | null;
    if (!rfq) {
      throw new NotFoundException({ code: 'RFQ_NOT_FOUND', message: 'Request for quotation not found' });
    }
    return rfq;
  }

  private async expireRfqIfNeeded(rfq: RfqWithRelations): Promise<void> {
    const isOpen = rfq.status === RfqStatus.OPEN || rfq.status === RfqStatus.QUOTED;
    if (isOpen && rfq.expiresAt && rfq.expiresAt.getTime() < Date.now()) {
      await this.prisma.$transaction(async (tx) => {
        await tx.rfqRequest.update({
          where: { id: rfq.id },
          data: { status: RfqStatus.EXPIRED },
        });
        await tx.rfqQuotation.updateMany({
          where: { rfqId: rfq.id, status: QuotationStatus.PENDING },
          data: { status: QuotationStatus.EXPIRED },
        });
      });
      rfq.status = RfqStatus.EXPIRED;
      rfq.quotations = (rfq.quotations ?? []).map((quotation) =>
        quotation.status === QuotationStatus.PENDING
          ? { ...quotation, status: QuotationStatus.EXPIRED }
          : quotation,
      );
    }
  }

  private toRfqDto(rfq: RfqWithRelations): RfqRequestDto {
    return {
      id: rfq.id,
      buyerUserId: rfq.buyerUserId,
      supplierBusinessId: rfq.supplierBusinessId,
      supplierName: rfq.supplier?.displayName ?? '',
      productId: rfq.productId,
      productName: rfq.product?.name ?? '',
      productSlug: rfq.product?.slug ?? '',
      variantId: rfq.variantId,
      variantName: rfq.variant?.name ?? null,
      quantity: rfq.quantity,
      targetUnitPrice: this.decimalToNumber(rfq.targetUnitPrice),
      currency: rfq.currency,
      message: rfq.message,
      status: rfq.status,
      expiresAt: rfq.expiresAt?.toISOString() ?? null,
      createdAt: rfq.createdAt.toISOString(),
      updatedAt: rfq.updatedAt.toISOString(),
      quotations: (rfq.quotations ?? []).map((quotation) => this.toQuotationDto(quotation)),
    };
  }

  private toQuotationDto(quotation: RfqQuotation): RfqQuotationDto {
    return {
      id: quotation.id,
      rfqId: quotation.rfqId,
      supplierBusinessId: quotation.supplierBusinessId,
      unitPrice: this.decimalToNumber(quotation.unitPrice) ?? 0,
      quantity: quotation.quantity,
      totalPrice: this.decimalToNumber(quotation.totalPrice) ?? 0,
      currency: quotation.currency,
      message: quotation.message,
      status: quotation.status,
      validUntil: quotation.validUntil?.toISOString() ?? null,
      createdAt: quotation.createdAt.toISOString(),
      updatedAt: quotation.updatedAt.toISOString(),
    };
  }

  async createRfq(
    buyerUserId: string,
    ability: AppAbility,
    dto: CreateRfqDto,
  ): Promise<RfqRequestDto> {
    if (!ability.can('create', subject('RfqRequest', { buyerUserId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to request quotations',
      });
    }

    const product = (await this.prisma.product.findUnique({
      where: { id: dto.productId },
      include: { variants: true, business: true },
    })) as ProductWithQuoteRelations | null;

    if (
      !product ||
      product.status !== ProductStatus.PUBLISHED ||
      !this.isBusinessPublic(product.business)
    ) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Published product was not found',
      });
    }
    if (!product.supportsWholesale) {
      throw new BadRequestException({
        code: 'RFQ_NOT_SUPPORTED',
        message: 'This product does not accept wholesale quotation requests',
      });
    }
    if (dto.variantId) {
      const variant = (product.variants ?? []).find((item) => item.id === dto.variantId);
      if (!variant || !variant.isActive) {
        throw new BadRequestException({
          code: 'VARIANT_NOT_AVAILABLE',
          message: 'The selected variant is not available',
        });
      }
    }

    const minOrderQty = Math.max(1, product.wholesaleMinQty ?? 1);
    if (dto.quantity < minOrderQty) {
      throw new BadRequestException({
        code: 'MOQ_NOT_MET',
        message: `Minimum order quantity is ${minOrderQty}`,
        details: { minOrderQty, requestedQuantity: dto.quantity },
      });
    }

    const expiresInDays = dto.expiresInDays ?? 14;
    const created = await this.prisma.rfqRequest.create({
      data: {
        buyerUserId,
        supplierBusinessId: product.businessId,
        productId: product.id,
        variantId: dto.variantId ?? null,
        quantity: dto.quantity,
        targetUnitPrice: dto.targetUnitPrice ?? null,
        currency: product.currency,
        message: dto.message?.trim() || null,
        status: RfqStatus.OPEN,
        expiresAt: new Date(Date.now() + expiresInDays * DAY_MS),
      },
    });

    return this.toRfqDto(await this.loadRfq(created.id));
  }

  async listBuyerRfqs(
    buyerUserId: string,
    query: BuyerRfqQueryDto,
  ): Promise<PaginatedResponse<RfqRequestDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.RfqRequestWhereInput = {
      buyerUserId,
      ...(query.status ? { status: query.status as RfqStatus } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.rfqRequest.findMany({
        where,
        include: this.rfqInclude(),
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.rfqRequest.count({ where }),
    ]);
    return {
      items: (items as RfqWithRelations[]).map((rfq) => this.toRfqDto(rfq)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getBuyerRfq(rfqId: string, ability: AppAbility): Promise<RfqRequestDto> {
    const rfq = await this.loadRfq(rfqId);
    if (!ability.can('read', subject('RfqRequest', rfq))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to view this quotation request',
      });
    }
    await this.expireRfqIfNeeded(rfq);
    return this.toRfqDto(rfq);
  }

  async updateBuyerRfqStatus(
    rfqId: string,
    ability: AppAbility,
    dto: UpdateRfqStatusDto,
  ): Promise<RfqRequestDto> {
    const rfq = await this.loadRfq(rfqId);
    if (!ability.can('update', subject('RfqRequest', rfq))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to change this quotation request',
      });
    }
    await this.expireRfqIfNeeded(rfq);
    if (rfq.status !== RfqStatus.OPEN && rfq.status !== RfqStatus.QUOTED) {
      throw new BadRequestException({
        code: 'INVALID_RFQ_TRANSITION',
        message: `Cannot change a quotation request in ${rfq.status} status`,
      });
    }
    const target = dto.status === 'CANCELLED' ? RfqStatus.CANCELLED : RfqStatus.DECLINED;
    await this.prisma.$transaction(async (tx) => {
      await tx.rfqRequest.update({ where: { id: rfqId }, data: { status: target } });
      await tx.rfqQuotation.updateMany({
        where: { rfqId, status: QuotationStatus.PENDING },
        data: { status: QuotationStatus.EXPIRED },
      });
    });
    return this.toRfqDto(await this.loadRfq(rfqId));
  }

  async decideQuotation(
    buyerUserId: string,
    ability: AppAbility,
    quotationId: string,
    dto: UpdateQuotationStatusDto,
  ): Promise<RfqQuotationDto> {
    if (dto.status === 'WITHDRAWN') {
      throw new BadRequestException({
        code: 'INVALID_QUOTATION_TRANSITION',
        message: 'Buyers cannot withdraw a supplier quotation',
      });
    }
    const quotation = await this.prisma.rfqQuotation.findUnique({ where: { id: quotationId } });
    if (!quotation) {
      throw new NotFoundException({
        code: 'QUOTATION_NOT_FOUND',
        message: 'Supplier quotation was not found',
      });
    }
    if (!ability.can('update', subject('RfqQuotation', quotation))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to decide on this quotation',
      });
    }
    if (quotation.status !== QuotationStatus.PENDING) {
      throw new BadRequestException({
        code: 'INVALID_QUOTATION_TRANSITION',
        message: `Cannot decide on a quotation in ${quotation.status} status`,
      });
    }

    if (dto.status === 'ACCEPTED') {
      await this.prisma.$transaction(async (tx) => {
        await tx.rfqQuotation.update({
          where: { id: quotationId },
          data: { status: QuotationStatus.ACCEPTED },
        });
        await tx.rfqQuotation.updateMany({
          where: {
            rfqId: quotation.rfqId,
            id: { not: quotationId },
            status: QuotationStatus.PENDING,
          },
          data: { status: QuotationStatus.DECLINED },
        });
        await tx.rfqRequest.update({
          where: { id: quotation.rfqId },
          data: { status: RfqStatus.ACCEPTED },
        });
      });
      await this.platformService
        .recordAuditLog({
          actorId: buyerUserId,
          actorRole: 'CUSTOMER',
          action: 'RFQ_QUOTATION_ACCEPTED',
          resource: 'rfq_quotations',
          resourceId: quotationId,
          afterState: { quotationId, rfqId: quotation.rfqId, status: QuotationStatus.ACCEPTED },
        })
        .catch(() => undefined);
    } else {
      await this.prisma.rfqQuotation.update({
        where: { id: quotationId },
        data: { status: QuotationStatus.DECLINED },
      });
    }

    const updated = await this.prisma.rfqQuotation.findUnique({ where: { id: quotationId } });
    return this.toQuotationDto(updated as RfqQuotation);
  }

  // ───────────────────────────── RFQ lifecycle (supplier) ─────────────────────────────

  async listSupplierRfqs(
    scopedBusinessIds: string[],
    query: SupplierRfqQueryDto,
  ): Promise<PaginatedResponse<RfqRequestDto>> {
    const businessIds = this.resolveOwnedBusinessIds(scopedBusinessIds);
    if (businessIds.length === 0) {
      return { items: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
    }
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.RfqRequestWhereInput = {
      supplierBusinessId: { in: businessIds },
      ...(query.status ? { status: query.status as RfqStatus } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.rfqRequest.findMany({
        where,
        include: this.rfqInclude(),
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.rfqRequest.count({ where }),
    ]);
    return {
      items: (items as RfqWithRelations[]).map((rfq) => this.toRfqDto(rfq)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getSupplierRfq(rfqId: string, ability: AppAbility): Promise<RfqRequestDto> {
    const rfq = await this.loadRfq(rfqId);
    if (!ability.can('read', subject('RfqRequest', rfq))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to view this quotation request',
      });
    }
    await this.expireRfqIfNeeded(rfq);
    return this.toRfqDto(rfq);
  }

  async createQuotation(
    ability: AppAbility,
    rfqId: string,
    dto: CreateQuotationDto,
  ): Promise<RfqQuotationDto> {
    const rfq = await this.loadRfq(rfqId);
    if (!ability.can('respond', subject('RfqRequest', rfq))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to respond to this quotation request',
      });
    }
    await this.expireRfqIfNeeded(rfq);
    if (rfq.status !== RfqStatus.OPEN && rfq.status !== RfqStatus.QUOTED) {
      throw new BadRequestException({
        code: 'INVALID_RFQ_TRANSITION',
        message: `Cannot respond to a quotation request in ${rfq.status} status`,
      });
    }
    const pending = (rfq.quotations ?? []).find(
      (quotation) =>
        quotation.supplierBusinessId === rfq.supplierBusinessId &&
        quotation.status === QuotationStatus.PENDING,
    );
    if (pending) {
      throw new ConflictException({
        code: 'QUOTATION_ALREADY_PENDING',
        message: 'A pending quotation already exists for this request',
      });
    }

    const validForDays = dto.validForDays ?? 7;
    const created = await this.prisma.$transaction(async (tx) => {
      const quotation = await tx.rfqQuotation.create({
        data: {
          rfqId,
          buyerUserId: rfq.buyerUserId,
          supplierBusinessId: rfq.supplierBusinessId,
          unitPrice: dto.unitPrice,
          quantity: dto.quantity,
          totalPrice: this.round2(dto.unitPrice * dto.quantity),
          currency: rfq.currency,
          message: dto.message?.trim() || null,
          status: QuotationStatus.PENDING,
          validUntil: new Date(Date.now() + validForDays * DAY_MS),
        },
      });
      await tx.rfqRequest.update({ where: { id: rfqId }, data: { status: RfqStatus.QUOTED } });
      return quotation;
    });

    return this.toQuotationDto(created);
  }

  async withdrawQuotation(ability: AppAbility, quotationId: string): Promise<RfqQuotationDto> {
    const quotation = await this.prisma.rfqQuotation.findUnique({ where: { id: quotationId } });
    if (!quotation) {
      throw new NotFoundException({
        code: 'QUOTATION_NOT_FOUND',
        message: 'Supplier quotation was not found',
      });
    }
    if (!ability.can('update', subject('RfqQuotation', quotation))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to withdraw this quotation',
      });
    }
    if (quotation.status !== QuotationStatus.PENDING) {
      throw new BadRequestException({
        code: 'INVALID_QUOTATION_TRANSITION',
        message: `Cannot withdraw a quotation in ${quotation.status} status`,
      });
    }
    const updated = await this.prisma.rfqQuotation.update({
      where: { id: quotationId },
      data: { status: QuotationStatus.WITHDRAWN },
    });
    return this.toQuotationDto(updated);
  }
}
