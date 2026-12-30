import { randomBytes } from 'node:crypto';
import { subject } from '@casl/ability';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BrandDto,
  CatalogDiscoveryFacetsDto,
  CatalogSearchSuggestionsDto,
  CategoryDetailDto,
  CategoryDto,
  CategoryRefDto,
  BrandRefDto,
  ProductAttributeDto,
  ProductDetailDto,
  ProductImageDto,
  ProductPricingTierDto,
  ProductSellerSummaryDto,
  ProductSummaryDto,
  ProductVariantDto,
  SellerProductDetailDto,
  PaginatedResponse,
  ProductStatus as SharedProductStatus,
  VerificationStatus as SharedVerificationStatus,
} from '@dukaamo/types';
import {
  MediaAccessMode,
  MediaAssetStatus,
  Prisma,
  ProductStatus,
  VerificationStatus,
  type Brand,
  type Business,
  type Category,
  type Product,
  type ProductAttribute,
  type ProductImage,
  type ProductVariant,
} from '@prisma/client';
import { buildPaginationMeta, type PaginationQueryDto } from '../common/pagination.dto';
import { resolvePublicMediaUrls } from '../media/public-media.util';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AppAbility } from '../rbac/casl-ability.factory';
import type {
  AdjustInventoryDto,
  AdminBrandsQueryDto,
  AdminCategoriesQueryDto,
  AdminProductsQueryDto,
  AdminUpdateProductStatusDto,
  CreateBrandDto,
  CreateCategoryDto,
  CreateProductDto,
  DiscoveryFacetsQueryDto,
  ModerateProductDto,
  ProductAttributeInputDto,
  ProductImageInputDto,
  ProductVariantInputDto,
  PublicBrandsQueryDto,
  PublicCategoriesQueryDto,
  PublicProductsQueryDto,
  SellerProductsQueryDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateSellerProductStatusDto,
} from './dto/catalog.dto';
import {
  SPONSORED_PLACEMENT_PROVIDER,
  type SponsoredPlacementProvider,
} from './sponsored-placement.provider';

export type CatalogAuditMeta = {
  actorId: string;
  actorRole: string;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type ProductRow = Product & {
  category?: Category | null;
  brand?: Brand | null;
  images?: ProductImage[];
  variants?: ProductVariant[];
  attributes?: ProductAttribute[];
  business?: Business | null;
};

const SELLER_TRANSITIONS: Record<ProductStatus, ProductStatus[]> = {
  DRAFT: [ProductStatus.PENDING_REVIEW, ProductStatus.ARCHIVED],
  PENDING_REVIEW: [ProductStatus.ARCHIVED],
  APPROVED: [ProductStatus.PUBLISHED, ProductStatus.ARCHIVED],
  REJECTED: [ProductStatus.PENDING_REVIEW, ProductStatus.ARCHIVED],
  PUBLISHED: [ProductStatus.PAUSED, ProductStatus.ARCHIVED],
  PAUSED: [ProductStatus.PUBLISHED, ProductStatus.ARCHIVED],
  OUT_OF_STOCK: [ProductStatus.PUBLISHED, ProductStatus.PAUSED, ProductStatus.ARCHIVED],
  ARCHIVED: [ProductStatus.PENDING_REVIEW],
};

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformService: PlatformService,
    @Inject(SPONSORED_PLACEMENT_PROVIDER)
    private readonly sponsoredPlacement: SponsoredPlacementProvider,
  ) {}

  // ───────────────────────────── Mapping helpers ─────────────────────────────

  private productInclude(detail = false): Prisma.ProductInclude {
    return {
      category: true,
      brand: true,
      images: { orderBy: { sortOrder: 'asc' } },
      business: true,
      ...(detail
        ? {
            variants: { orderBy: { sortOrder: 'asc' } },
            attributes: { orderBy: { sortOrder: 'asc' } },
          }
        : {}),
    };
  }

  private decimalToNumber(value: Prisma.Decimal | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    return Number(value);
  }

  /**
   * Collects the Cloudinary asset keys needed to render a batch of products.
   * Listings only require the primary image; detail views hydrate every image.
   */
  private collectProductImageKeys(products: ProductRow[], detail: boolean): string[] {
    const keys: string[] = [];
    for (const product of products) {
      const images = product.images ?? [];
      if (detail) {
        for (const image of images) keys.push(image.assetKey);
        continue;
      }
      const primary = images.find((image) => image.isPrimary) ?? images[0];
      if (primary) keys.push(primary.assetKey);
    }
    return keys;
  }

  private async resolveProductImageUrls(
    products: ProductRow[],
    detail = false,
  ): Promise<Map<string, string>> {
    return resolvePublicMediaUrls(this.prisma, this.collectProductImageKeys(products, detail));
  }

  private parseStringArray(value: Prisma.JsonValue | null | undefined): string[] {
    if (!Array.isArray(value)) return [];
    return value.map((item) => String(item));
  }

  private parseStringMap(value: Prisma.JsonValue | null | undefined): Record<string, string> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result: Record<string, string> = {};
    for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
      result[key] = String(raw);
    }
    return result;
  }

  parsePricingTiers(value: Prisma.JsonValue | null | undefined): ProductPricingTierDto[] {
    if (!Array.isArray(value)) return [];
    const tiers: ProductPricingTierDto[] = [];
    for (const raw of value) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const record = raw as Record<string, unknown>;
      const minQty = Number(record.minQty);
      const unitPrice = Number(record.unitPrice);
      if (!Number.isFinite(minQty) || !Number.isFinite(unitPrice)) continue;
      const maxQty =
        record.maxQty === null || record.maxQty === undefined ? null : Number(record.maxQty);
      tiers.push({ minQty, maxQty, unitPrice });
    }
    return tiers;
  }

  private toCategoryRef(category: Category): CategoryRefDto {
    return {
      id: category.id,
      slug: category.slug,
      nameEn: category.nameEn,
      nameSo: category.nameSo,
    };
  }

  private toBrandRef(brand: Brand): BrandRefDto {
    return { id: brand.id, slug: brand.slug, name: brand.name };
  }

  private toCategoryDto(category: Category): CategoryDto {
    return {
      id: category.id,
      parentId: category.parentId,
      slug: category.slug,
      nameEn: category.nameEn,
      nameSo: category.nameSo,
      description: category.description,
      iconAssetKey: category.iconAssetKey,
      sortOrder: category.sortOrder,
      isActive: category.isActive,
      createdAt: category.createdAt.toISOString(),
      updatedAt: category.updatedAt.toISOString(),
    };
  }

  private toBrandDto(brand: Brand): BrandDto {
    return {
      id: brand.id,
      slug: brand.slug,
      name: brand.name,
      description: brand.description,
      logoAssetKey: brand.logoAssetKey,
      isVerified: brand.isVerified,
      isActive: brand.isActive,
      createdAt: brand.createdAt.toISOString(),
      updatedAt: brand.updatedAt.toISOString(),
    };
  }

  private toProductSummary(
    product: ProductRow,
    sponsored = false,
    imageUrls: ReadonlyMap<string, string> = new Map(),
  ): ProductSummaryDto {
    const images = product.images ?? [];
    const primary = images.find((image) => image.isPrimary) ?? images[0] ?? null;
    const availableQty = Math.max(0, product.stockQty - product.reservedQty);
    const business: ProductSellerSummaryDto | null = product.business
      ? {
          id: product.business.id,
          displayName: product.business.displayName,
          slug: product.business.slug,
          businessType: product.business.businessType,
          region: product.business.region,
          city: product.business.city,
          verificationStatus: product.business.verificationStatus,
          isPubliclyActive: product.business.isPubliclyActive,
        }
      : null;
    return {
      id: product.id,
      businessId: product.businessId,
      categoryId: product.categoryId,
      brandId: product.brandId,
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      shortDescription: product.shortDescription,
      status: product.status as SharedProductStatus,
      currency: product.currency,
      retailPrice: this.decimalToNumber(product.retailPrice),
      wholesalePrice: this.decimalToNumber(product.wholesalePrice),
      wholesaleMinQty: product.wholesaleMinQty,
      supportsRetail: product.supportsRetail,
      supportsWholesale: product.supportsWholesale,
      stockQty: product.stockQty,
      reservedQty: product.reservedQty,
      availableQty,
      lowStockThreshold: product.lowStockThreshold,
      isFeatured: product.isFeatured,
      sponsored,
      totalSold: product.totalSold,
      ratingAvg: Number(product.ratingAvg),
      ratingCount: product.ratingCount,
      primaryImageAssetKey: primary?.assetKey ?? null,
      primaryImageUrl: primary ? (imageUrls.get(primary.assetKey) ?? null) : null,
      category: product.category ? this.toCategoryRef(product.category) : null,
      brand: product.brand ? this.toBrandRef(product.brand) : null,
      business,
      publishedAt: product.publishedAt?.toISOString() ?? null,
      createdAt: product.createdAt.toISOString(),
      updatedAt: product.updatedAt.toISOString(),
    };
  }

  private toProductDetail(
    product: ProductRow,
    imageUrls: ReadonlyMap<string, string> = new Map(),
  ): ProductDetailDto {
    const images: ProductImageDto[] = (product.images ?? []).map((image) => ({
      id: image.id,
      assetKey: image.assetKey,
      secureUrl: imageUrls.get(image.assetKey) ?? null,
      altText: image.altText,
      sortOrder: image.sortOrder,
      isPrimary: image.isPrimary,
    }));
    const variants: ProductVariantDto[] = (product.variants ?? []).map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      name: variant.name,
      retailPrice: this.decimalToNumber(variant.retailPrice),
      wholesalePrice: this.decimalToNumber(variant.wholesalePrice),
      stockQty: variant.stockQty,
      reservedQty: variant.reservedQty,
      availableQty: Math.max(0, variant.stockQty - variant.reservedQty),
      attributes: this.parseStringMap(variant.attributes),
      isDefault: variant.isDefault,
      isActive: variant.isActive,
      sortOrder: variant.sortOrder,
    }));
    const attributes: ProductAttributeDto[] = (product.attributes ?? []).map((attribute) => ({
      id: attribute.id,
      name: attribute.name,
      value: attribute.value,
      sortOrder: attribute.sortOrder,
    }));
    return {
      ...this.toProductSummary(product, false, imageUrls),
      description: product.description,
      weightGrams: product.weightGrams,
      dimensions: (product.dimensions ?? null) as Record<string, string | number> | null,
      tags: this.parseStringArray(product.tags),
      pricingTiers: this.parsePricingTiers(product.pricingTiers),
      images,
      variants,
      attributes,
      business: product.business
        ? {
            id: product.business.id,
            displayName: product.business.displayName,
            slug: product.business.slug,
            businessType: product.business.businessType,
            region: product.business.region,
            city: product.business.city,
            verificationStatus: product.business.verificationStatus as SharedVerificationStatus,
            isPubliclyActive: product.business.isPubliclyActive,
          }
        : null,
    };
  }

  private toSellerProductDetail(
    product: ProductRow,
    imageUrls: ReadonlyMap<string, string> = new Map(),
  ): SellerProductDetailDto {
    return {
      ...this.toProductDetail(product, imageUrls),
      moderationNote: product.moderationNote,
      moderatedAt: product.moderatedAt?.toISOString() ?? null,
      submittedAt: product.submittedAt?.toISOString() ?? null,
    };
  }

  // ───────────────────────────── Guards & validation ─────────────────────────────

  private isBusinessPublic(business: Business | null | undefined): boolean {
    return Boolean(
      business &&
        business.verificationStatus === VerificationStatus.APPROVED &&
        business.isPubliclyActive,
    );
  }

  private assertCanWriteProduct(ability: AppAbility, businessId: string): void {
    if (!ability.can('update', subject('Product', { businessId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to manage products for this business',
      });
    }
  }

  private assertCanReadProduct(ability: AppAbility, businessId: string): void {
    if (!ability.can('read', subject('Product', { businessId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to read products for this business',
      });
    }
  }

  private buildSlug(text: string, requested?: string): string {
    if (requested?.trim()) return requested.trim().toLowerCase();
    const base = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);
    return `${base || 'dukaamo-product'}-${randomBytes(2).toString('hex')}`;
  }

  private async resolveUniqueProductSlug(base: string, excludeId?: string): Promise<string> {
    let candidate = base;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const existing = await this.prisma.product.findUnique({ where: { slug: candidate } });
      if (!existing || existing.id === excludeId) return candidate;
      candidate = `${base}-${randomBytes(2).toString('hex')}`;
    }
    throw new ConflictException({
      code: 'SLUG_ALREADY_IN_USE',
      message: 'Product slug is already taken',
    });
  }

  private async assertPublicAssetKey(
    rawKey: string | null | undefined,
    businessId?: string,
  ): Promise<void> {
    const key = rawKey?.trim();
    if (!key || !key.startsWith('dukaamo/')) return;
    const asset = await this.prisma.mediaAsset.findUnique({ where: { assetKey: key } });
    if (!asset) {
      throw new BadRequestException({
        code: 'MEDIA_ASSET_NOT_FOUND',
        message: 'Referenced Cloudinary media asset does not exist',
      });
    }
    if (asset.accessMode !== MediaAccessMode.PUBLIC) {
      throw new BadRequestException({
        code: 'PRIVATE_ASSET_FORBIDDEN_ON_PUBLIC_PRODUCT',
        message: 'Only PUBLIC media assets may be attached to published catalog content',
      });
    }
    if (asset.status !== MediaAssetStatus.READY) {
      throw new BadRequestException({
        code: 'MEDIA_ASSET_NOT_READY',
        message: 'Media upload must be confirmed before attaching to a product',
      });
    }
    if (businessId && asset.businessId && asset.businessId !== businessId) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'Media asset belongs to a different business',
      });
    }
  }

  private async assertProductImages(
    businessId: string,
    images: ProductImageInputDto[] | undefined,
  ): Promise<void> {
    if (!images?.length) return;
    await Promise.all(images.map((image) => this.assertPublicAssetKey(image.assetKey, businessId)));
  }

  private assertPricingConsistency(input: {
    supportsRetail: boolean;
    supportsWholesale: boolean;
    retailPrice: number | null;
    wholesalePrice: number | null;
    wholesaleMinQty: number | null;
  }): void {
    if (!input.supportsRetail && !input.supportsWholesale) {
      throw new BadRequestException({
        code: 'NO_SALES_CHANNEL',
        message: 'A product must support at least one of the retail or wholesale channels',
      });
    }
    if (input.supportsRetail && input.retailPrice === null) {
      throw new BadRequestException({
        code: 'RETAIL_PRICE_REQUIRED',
        message: 'Retail price is required when the retail channel is enabled',
      });
    }
    if (input.supportsWholesale) {
      if (input.wholesalePrice === null) {
        throw new BadRequestException({
          code: 'WHOLESALE_PRICE_REQUIRED',
          message: 'Wholesale price is required when the wholesale channel is enabled',
        });
      }
      if (input.wholesaleMinQty === null || input.wholesaleMinQty < 1) {
        throw new BadRequestException({
          code: 'WHOLESALE_MIN_QTY_REQUIRED',
          message: 'A minimum order quantity (MOQ) is required for wholesale products',
        });
      }
      if (
        input.retailPrice !== null &&
        input.wholesalePrice !== null &&
        input.wholesalePrice > input.retailPrice
      ) {
        throw new BadRequestException({
          code: 'WHOLESALE_PRICE_EXCEEDS_RETAIL',
          message: 'Wholesale unit price cannot exceed the retail price',
        });
      }
    }
  }

  private normalizeVariants(
    variants: ProductVariantInputDto[] | undefined,
  ): ProductVariantInputDto[] {
    if (!variants?.length) return [];
    const seen = new Set<string>();
    for (const variant of variants) {
      const sku = variant.sku.trim().toUpperCase();
      if (seen.has(sku)) {
        throw new BadRequestException({
          code: 'DUPLICATE_VARIANT_SKU',
          message: `Duplicate variant SKU detected: ${sku}`,
        });
      }
      seen.add(sku);
    }
    return variants;
  }

  private async writeSubResources(
    tx: Prisma.TransactionClient,
    productId: string,
    data: {
      images?: ProductImageInputDto[];
      variants?: ProductVariantInputDto[];
      attributes?: ProductAttributeInputDto[];
    },
  ): Promise<void> {
    if (data.images?.length) {
      const primaryIndex = data.images.findIndex((image) => image.isPrimary);
      await tx.productImage.createMany({
        data: data.images.map((image, index) => ({
          productId,
          assetKey: image.assetKey.trim(),
          altText: image.altText?.trim() || null,
          sortOrder: image.sortOrder ?? index,
          isPrimary: primaryIndex === -1 ? index === 0 : index === primaryIndex,
        })),
      });
    }
    if (data.variants?.length) {
      const defaultIndex = data.variants.findIndex((variant) => variant.isDefault);
      await tx.productVariant.createMany({
        data: data.variants.map((variant, index) => ({
          productId,
          sku: variant.sku.trim(),
          name: variant.name.trim(),
          retailPrice: variant.retailPrice ?? null,
          wholesalePrice: variant.wholesalePrice ?? null,
          stockQty: variant.stockQty ?? 0,
          reservedQty: 0,
          attributes: (variant.attributes ?? null) as Prisma.InputJsonValue,
          isDefault: defaultIndex === -1 ? index === 0 : index === defaultIndex,
          isActive: variant.isActive ?? true,
          sortOrder: variant.sortOrder ?? index,
        })),
      });
    }
    if (data.attributes?.length) {
      await tx.productAttribute.createMany({
        data: data.attributes.map((attribute, index) => ({
          productId,
          name: attribute.name.trim(),
          value: attribute.value.trim(),
          sortOrder: attribute.sortOrder ?? index,
        })),
      });
    }
  }

  private resolveOwnedBusinessIds(scopedBusinessIds: string[]): string[] {
    return Array.from(new Set(scopedBusinessIds.filter(Boolean)));
  }

  // ───────────────────────────── Public catalog ─────────────────────────────

  async listPublicCategories(
    query: PublicCategoriesQueryDto,
  ): Promise<PaginatedResponse<CategoryDto>> {
    const skip = (query.page - 1) * query.limit;
    const search = query.search?.trim();
    const where: Prisma.CategoryWhereInput = {
      isActive: true,
      ...(query.parentId ? { parentId: query.parentId } : {}),
      ...(search
        ? {
            OR: [
              { nameEn: { contains: search, mode: 'insensitive' } },
              { nameSo: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.category.count({ where }),
    ]);
    return {
      items: items.map((category) => this.toCategoryDto(category)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getPublicCategoryBySlug(slug: string): Promise<CategoryDetailDto> {
    const category = await this.prisma.category.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      include: { parent: true, children: true },
    });
    if (!category || !category.isActive) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Active category was not found',
      });
    }
    const parent = (category as Category & { parent?: Category | null }).parent ?? null;
    const children =
      (category as Category & { children?: Category[] }).children?.filter(
        (child) => child.isActive,
      ) ?? [];
    return {
      ...this.toCategoryDto(category),
      parent: parent ? this.toCategoryRef(parent) : null,
      children: children.map((child) => this.toCategoryDto(child)),
    };
  }

  async listPublicBrands(query: PublicBrandsQueryDto): Promise<PaginatedResponse<BrandDto>> {
    const skip = (query.page - 1) * query.limit;
    const search = query.search?.trim();
    const where: Prisma.BrandWhereInput = {
      isActive: true,
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        orderBy: [{ name: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.brand.count({ where }),
    ]);
    return {
      items: items.map((brand) => this.toBrandDto(brand)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  private resolvePublicProductOrder(
    sortBy: PublicProductsQueryDto['sortBy'],
  ): Prisma.ProductOrderByWithRelationInput {
    switch (sortBy) {
      case 'price_asc':
        return { retailPrice: 'asc' };
      case 'price_desc':
        return { retailPrice: 'desc' };
      case 'popular':
        return { totalSold: 'desc' };
      case 'rating':
        return { ratingAvg: 'desc' };
      case 'oldest':
        return { createdAt: 'asc' };
      case 'newest':
      default:
        return { createdAt: 'desc' };
    }
  }

  /**
   * Phase 10/12 — Shared builder for the public, buyer-facing product filter set.
   * Enforces published + verified-business gating plus the discovery filters used by
   * both the product listing and the discovery facets endpoint.
   */
  private buildPublicProductWhere(query: PublicProductsQueryDto): Prisma.ProductWhereInput {
    const search = query.search?.trim();
    const categorySlug = query.category?.trim().toLowerCase();
    const brandSlug = query.brand?.trim().toLowerCase();
    return {
      status: ProductStatus.PUBLISHED,
      business: {
        verificationStatus: VerificationStatus.APPROVED,
        isPubliclyActive: true,
      },
      ...(categorySlug ? { category: { slug: categorySlug } } : {}),
      ...(brandSlug ? { brand: { slug: brandSlug } } : {}),
      ...(query.channel === 'retail' ? { supportsRetail: true } : {}),
      ...(query.channel === 'wholesale' ? { supportsWholesale: true } : {}),
      ...(query.featured !== undefined ? { isFeatured: query.featured } : {}),
      ...(query.minRating !== undefined ? { ratingAvg: { gte: query.minRating } } : {}),
      // Reservation-aware availability arrives with the cart/orders phases; reservedQty is 0 until then.
      ...(query.inStock === true ? { stockQty: { gt: 0 } } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            retailPrice: {
              ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
              ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { shortDescription: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
  }

  async listPublicProducts(
    query: PublicProductsQueryDto,
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where = this.buildPublicProductWhere(query);

    // Sponsored labeling hook (Phase 12) — the placement provider returns the product
    // ids eligible for sponsorship. We never fabricate placements, so an empty set
    // simply yields organic results only; Phase 22 supplies real campaign data.
    const sponsoredIds = new Set(
      await this.sponsoredPlacement.getSponsoredProductIds({
        query: query.search?.trim(),
        categorySlug: query.category?.trim().toLowerCase(),
        brandSlug: query.brand?.trim().toLowerCase(),
        limit: query.limit,
      }),
    );
    if (query.sponsored === true) {
      if (sponsoredIds.size === 0) {
        return { items: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
      }
      where.id = { in: Array.from(sponsoredIds) };
    }

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: this.productInclude(false),
        orderBy: this.resolvePublicProductOrder(query.sortBy),
        skip,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    const rows = items as ProductRow[];
    const imageUrls = await this.resolveProductImageUrls(rows);
    return {
      items: rows.map((product) =>
        this.toProductSummary(product, sponsoredIds.has(product.id), imageUrls),
      ),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  /**
   * Phase 12 — Discovery facets for the buyer filter sidebar. Counts are computed over
   * the same publicly-eligible filter set as the listing so buyers only see options
   * that can actually return results.
   */
  async discoveryFacets(query: DiscoveryFacetsQueryDto): Promise<CatalogDiscoveryFacetsDto> {
    const where = this.buildPublicProductWhere(query);
    const [total, retailCount, wholesaleCount, inStockCount, categoryGroups, brandGroups, priceAgg] =
      await Promise.all([
        this.prisma.product.count({ where }),
        this.prisma.product.count({ where: { ...where, supportsRetail: true } }),
        this.prisma.product.count({ where: { ...where, supportsWholesale: true } }),
        this.prisma.product.count({ where: { ...where, stockQty: { gt: 0 } } }),
        this.prisma.product.groupBy({ by: ['categoryId'], where, _count: { _all: true } }),
        this.prisma.product.groupBy({ by: ['brandId'], where, _count: { _all: true } }),
        this.prisma.product.aggregate({
          where,
          _min: { retailPrice: true },
          _max: { retailPrice: true },
        }),
      ]);

    const categoryIds = categoryGroups.map((group) => group.categoryId);
    const brandIds = brandGroups
      .map((group) => group.brandId)
      .filter((value): value is string => Boolean(value));
    const [categoryRows, brandRows] = await Promise.all([
      categoryIds.length
        ? this.prisma.category.findMany({ where: { id: { in: categoryIds } } })
        : Promise.resolve([] as Category[]),
      brandIds.length
        ? this.prisma.brand.findMany({ where: { id: { in: brandIds } } })
        : Promise.resolve([] as Brand[]),
    ]);
    const categoryById = new Map(categoryRows.map((category) => [category.id, category]));
    const brandById = new Map(brandRows.map((brand) => [brand.id, brand]));

    const categories = categoryGroups
      .map((group) => {
        const category = categoryById.get(group.categoryId);
        return category
          ? {
              slug: category.slug,
              nameEn: category.nameEn,
              nameSo: category.nameSo,
              count: group._count._all,
            }
          : null;
      })
      .filter(
        (entry): entry is { slug: string; nameEn: string; nameSo: string; count: number } =>
          Boolean(entry),
      )
      .sort((a, b) => b.count - a.count || a.nameEn.localeCompare(b.nameEn));

    const brands = brandGroups
      .map((group) => {
        const brand = group.brandId ? brandById.get(group.brandId) : undefined;
        return brand ? { slug: brand.slug, name: brand.name, count: group._count._all } : null;
      })
      .filter((entry): entry is { slug: string; name: string; count: number } => Boolean(entry))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    return {
      total,
      categories,
      brands,
      channels: { retail: retailCount, wholesale: wholesaleCount },
      availability: { inStock: inStockCount, outOfStock: total - inStockCount },
      priceRange: {
        min: this.decimalToNumber(priceAgg._min.retailPrice),
        max: this.decimalToNumber(priceAgg._max.retailPrice),
      },
    };
  }

  async getPublicProductBySlug(slug: string): Promise<ProductDetailDto> {
    const product = (await this.prisma.product.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      include: this.productInclude(true),
    })) as ProductRow | null;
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
    const imageUrls = await this.resolveProductImageUrls([product], true);
    return this.toProductDetail(product, imageUrls);
  }

  /**
   * Phase 11 — Public, channel-filtered listing of a single supplier's published products.
   * Reuses the public product visibility gating so wholesale storefronts cannot leak drafts.
   */
  async listBusinessPublicProducts(
    businessId: string,
    query: PaginationQueryDto & { channel?: 'retail' | 'wholesale' },
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.ProductWhereInput = {
      businessId,
      status: ProductStatus.PUBLISHED,
      business: {
        verificationStatus: VerificationStatus.APPROVED,
        isPubliclyActive: true,
      },
      ...(query.channel === 'retail' ? { supportsRetail: true } : {}),
      ...(query.channel === 'wholesale' ? { supportsWholesale: true } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: this.productInclude(false),
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    const rows = items as ProductRow[];
    const imageUrls = await this.resolveProductImageUrls(rows);
    return {
      items: rows.map((product) => this.toProductSummary(product, false, imageUrls)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async suggestSearch(rawQuery: string, limit = 8): Promise<CatalogSearchSuggestionsDto> {
    const term = rawQuery.trim();
    const match = { contains: term, mode: 'insensitive' as const };
    const [products, categories, brands] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          status: ProductStatus.PUBLISHED,
          business: { verificationStatus: VerificationStatus.APPROVED, isPubliclyActive: true },
          name: match,
        },
        select: { id: true, name: true, slug: true },
        take: limit,
      }),
      this.prisma.category.findMany({
        where: { isActive: true, OR: [{ nameEn: match }, { nameSo: match }] },
        select: { id: true, nameEn: true, nameSo: true, slug: true },
        take: 5,
      }),
      this.prisma.brand.findMany({
        where: { isActive: true, name: match },
        select: { id: true, name: true, slug: true },
        take: 5,
      }),
    ]);
    return { query: term, products, categories, brands };
  }

  // ───────────────────────────── Seller catalog ─────────────────────────────

  async listSellerProducts(
    scopedBusinessIds: string[],
    query: SellerProductsQueryDto,
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    const businessIds = this.resolveOwnedBusinessIds(scopedBusinessIds);
    if (businessIds.length === 0) {
      return { items: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
    }
    const skip = (query.page - 1) * query.limit;
    const search = query.search?.trim();
    const where: Prisma.ProductWhereInput = {
      businessId: { in: businessIds },
      ...(query.status ? { status: query.status as ProductStatus } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: this.productInclude(false),
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    const rows = items as ProductRow[];
    const imageUrls = await this.resolveProductImageUrls(rows);
    return {
      items: rows.map((product) => this.toProductSummary(product, false, imageUrls)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getSellerProduct(productId: string, ability: AppAbility): Promise<SellerProductDetailDto> {
    const product = (await this.prisma.product.findUnique({
      where: { id: productId },
      include: this.productInclude(true),
    })) as ProductRow | null;
    if (!product) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    this.assertCanReadProduct(ability, product.businessId);
    const imageUrls = await this.resolveProductImageUrls([product], true);
    return this.toSellerProductDetail(product, imageUrls);
  }

  async createSellerProduct(
    ability: AppAbility,
    dto: CreateProductDto,
  ): Promise<SellerProductDetailDto> {
    if (!ability.can('create', subject('Product', { businessId: dto.businessId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to create products for this business',
      });
    }
    const business = await this.prisma.business.findUnique({ where: { id: dto.businessId } });
    if (!business) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business was not found',
      });
    }
    const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
    if (!category || !category.isActive) {
      throw new BadRequestException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'An active category is required',
      });
    }
    if (dto.brandId) {
      const brand = await this.prisma.brand.findUnique({ where: { id: dto.brandId } });
      if (!brand) {
        throw new BadRequestException({
          code: 'BRAND_NOT_FOUND',
          message: 'Referenced brand was not found',
        });
      }
    }
    const supportsRetail = dto.supportsRetail ?? true;
    const supportsWholesale = dto.supportsWholesale ?? false;
    this.assertPricingConsistency({
      supportsRetail,
      supportsWholesale,
      retailPrice: dto.retailPrice ?? null,
      wholesalePrice: dto.wholesalePrice ?? null,
      wholesaleMinQty: dto.wholesaleMinQty ?? null,
    });
    await this.assertProductImages(business.id, dto.images);

    const slug = await this.resolveUniqueProductSlug(this.buildSlug(dto.name, dto.slug));
    const variants = this.normalizeVariants(dto.variants);

    const created = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          businessId: dto.businessId,
          categoryId: dto.categoryId,
          brandId: dto.brandId ?? null,
          name: dto.name.trim(),
          slug,
          sku: dto.sku?.trim() || null,
          shortDescription: dto.shortDescription?.trim() || null,
          description: dto.description?.trim() || null,
          currency: dto.currency ?? 'USD',
          retailPrice: dto.retailPrice ?? null,
          wholesalePrice: dto.wholesalePrice ?? null,
          wholesaleMinQty: dto.wholesaleMinQty ?? null,
          pricingTiers: (dto.pricingTiers?.length ? dto.pricingTiers : undefined) as
            | Prisma.InputJsonValue
            | undefined,
          supportsRetail,
          supportsWholesale,
          stockQty: dto.stockQty ?? 0,
          lowStockThreshold: dto.lowStockThreshold ?? 5,
          weightGrams: dto.weightGrams ?? null,
          dimensions: (dto.dimensions ?? undefined) as Prisma.InputJsonValue | undefined,
          tags: (dto.tags?.length ? dto.tags : undefined) as Prisma.InputJsonValue | undefined,
          isFeatured: dto.isFeatured ?? false,
          status: ProductStatus.DRAFT,
        },
      });
      await this.writeSubResources(tx, product.id, {
        images: dto.images,
        variants,
        attributes: dto.attributes,
      });
      return product;
    });

    return this.getSellerProduct(created.id, ability);
  }

  async updateSellerProduct(
    productId: string,
    ability: AppAbility,
    dto: UpdateProductDto,
  ): Promise<SellerProductDetailDto> {
    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    this.assertCanWriteProduct(ability, existing.businessId);

    if (dto.categoryId) {
      const category = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!category || !category.isActive) {
        throw new BadRequestException({
          code: 'CATEGORY_NOT_FOUND',
          message: 'An active category is required',
        });
      }
    }
    if (dto.brandId) {
      const brand = await this.prisma.brand.findUnique({ where: { id: dto.brandId } });
      if (!brand) {
        throw new BadRequestException({
          code: 'BRAND_NOT_FOUND',
          message: 'Referenced brand was not found',
        });
      }
    }

    const supportsRetail = dto.supportsRetail ?? existing.supportsRetail;
    const supportsWholesale = dto.supportsWholesale ?? existing.supportsWholesale;
    const retailPrice =
      dto.retailPrice !== undefined ? dto.retailPrice : this.decimalToNumber(existing.retailPrice);
    const wholesalePrice =
      dto.wholesalePrice !== undefined
        ? dto.wholesalePrice
        : this.decimalToNumber(existing.wholesalePrice);
    const wholesaleMinQty =
      dto.wholesaleMinQty !== undefined ? dto.wholesaleMinQty : existing.wholesaleMinQty;
    this.assertPricingConsistency({
      supportsRetail,
      supportsWholesale,
      retailPrice,
      wholesalePrice,
      wholesaleMinQty,
    });
    await this.assertProductImages(existing.businessId, dto.images);

    const slug = dto.slug
      ? await this.resolveUniqueProductSlug(
          this.buildSlug(dto.name ?? existing.name, dto.slug),
          productId,
        )
      : undefined;
    const variants = dto.variants !== undefined ? this.normalizeVariants(dto.variants) : undefined;

    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({ where: { id: productId }, data: this.buildScalarUpdate(dto, slug) });
      if (dto.images !== undefined) {
        await tx.productImage.deleteMany({ where: { productId } });
        await this.writeSubResources(tx, productId, { images: dto.images });
      }
      if (variants !== undefined) {
        await tx.productVariant.deleteMany({ where: { productId } });
        await this.writeSubResources(tx, productId, { variants });
      }
      if (dto.attributes !== undefined) {
        await tx.productAttribute.deleteMany({ where: { productId } });
        await this.writeSubResources(tx, productId, { attributes: dto.attributes });
      }
    });

    return this.getSellerProduct(productId, ability);
  }

  private buildScalarUpdate(dto: UpdateProductDto, slug?: string): Prisma.ProductUncheckedUpdateInput {
    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (slug !== undefined) data.slug = slug;
    if (dto.categoryId !== undefined) data.categoryId = dto.categoryId;
    if (dto.brandId !== undefined) data.brandId = dto.brandId ?? null;
    if (dto.sku !== undefined) data.sku = dto.sku ? dto.sku.trim() : null;
    if (dto.shortDescription !== undefined) {
      data.shortDescription = dto.shortDescription ? dto.shortDescription.trim() : null;
    }
    if (dto.description !== undefined) {
      data.description = dto.description ? dto.description.trim() : null;
    }
    if (dto.currency !== undefined) data.currency = dto.currency;
    if (dto.retailPrice !== undefined) data.retailPrice = dto.retailPrice ?? null;
    if (dto.wholesalePrice !== undefined) data.wholesalePrice = dto.wholesalePrice ?? null;
    if (dto.wholesaleMinQty !== undefined) data.wholesaleMinQty = dto.wholesaleMinQty ?? null;
    if (dto.pricingTiers !== undefined) {
      data.pricingTiers = dto.pricingTiers.length ? dto.pricingTiers : Prisma.JsonNull;
    }
    if (dto.supportsRetail !== undefined) data.supportsRetail = dto.supportsRetail;
    if (dto.supportsWholesale !== undefined) data.supportsWholesale = dto.supportsWholesale;
    if (dto.stockQty !== undefined) data.stockQty = dto.stockQty;
    if (dto.lowStockThreshold !== undefined) data.lowStockThreshold = dto.lowStockThreshold;
    if (dto.weightGrams !== undefined) data.weightGrams = dto.weightGrams ?? null;
    if (dto.dimensions !== undefined) {
      data.dimensions = dto.dimensions ?? Prisma.JsonNull;
    }
    if (dto.tags !== undefined) data.tags = dto.tags.length ? dto.tags : Prisma.JsonNull;
    if (dto.isFeatured !== undefined) data.isFeatured = dto.isFeatured;
    return data as Prisma.ProductUncheckedUpdateInput;
  }

  async updateSellerProductStatus(
    productId: string,
    ability: AppAbility,
    dto: UpdateSellerProductStatusDto,
  ): Promise<SellerProductDetailDto> {
    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    this.assertCanWriteProduct(ability, existing.businessId);

    const target = dto.status as ProductStatus;
    const allowed = SELLER_TRANSITIONS[existing.status] ?? [];
    if (!allowed.includes(target)) {
      throw new BadRequestException({
        code: 'INVALID_STATUS_TRANSITION',
        message: `Cannot transition product from ${existing.status} to ${target}`,
      });
    }

    const data: Prisma.ProductUncheckedUpdateInput = { status: target };
    if (target === ProductStatus.PENDING_REVIEW) {
      data.submittedAt = new Date();
      data.moderationNote = null;
    }
    if (target === ProductStatus.PUBLISHED) {
      const business = await this.prisma.business.findUnique({ where: { id: existing.businessId } });
      if (!this.isBusinessPublic(business)) {
        throw new BadRequestException({
          code: 'BUSINESS_NOT_ELIGIBLE_FOR_PUBLICATION',
          message: 'Only verified and publicly active businesses can publish products',
        });
      }
      if (existing.stockQty - existing.reservedQty <= 0) {
        throw new BadRequestException({
          code: 'PRODUCT_OUT_OF_STOCK',
          message: 'Cannot publish a product with no available stock',
        });
      }
      data.publishedAt = existing.publishedAt ?? new Date();
    }

    await this.prisma.product.update({ where: { id: productId }, data });
    return this.getSellerProduct(productId, ability);
  }

  async adjustSellerInventory(
    productId: string,
    ability: AppAbility,
    dto: AdjustInventoryDto,
  ): Promise<SellerProductDetailDto> {
    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    this.assertCanWriteProduct(ability, existing.businessId);

    const stockQty = dto.stockQty ?? existing.stockQty;
    const lowStockThreshold = dto.lowStockThreshold ?? existing.lowStockThreshold;
    if (stockQty < existing.reservedQty) {
      throw new BadRequestException({
        code: 'INSUFFICIENT_STOCK_FOR_RESERVATIONS',
        message: 'Stock cannot be reduced below the quantity already reserved by open orders',
      });
    }

    let status = existing.status;
    if (existing.status === ProductStatus.PUBLISHED && stockQty - existing.reservedQty <= 0) {
      status = ProductStatus.OUT_OF_STOCK;
    } else if (existing.status === ProductStatus.OUT_OF_STOCK && stockQty > 0) {
      status = ProductStatus.PUBLISHED;
    }

    await this.prisma.product.update({
      where: { id: productId },
      data: { stockQty, lowStockThreshold, status },
    });
    return this.getSellerProduct(productId, ability);
  }

  async deleteSellerProduct(
    productId: string,
    ability: AppAbility,
  ): Promise<{ deleted: true }> {
    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    if (!ability.can('delete', subject('Product', { businessId: existing.businessId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to delete products for this business',
      });
    }
    const deletableStatuses: ProductStatus[] = [
      ProductStatus.DRAFT,
      ProductStatus.REJECTED,
      ProductStatus.ARCHIVED,
    ];
    if (!deletableStatuses.includes(existing.status)) {
      throw new BadRequestException({
        code: 'PRODUCT_DELETE_REQUIRES_ARCHIVE',
        message: 'Published or approved products must be archived before deletion',
      });
    }
    await this.prisma.product.delete({ where: { id: productId } });
    return { deleted: true };
  }

  // ───────────────────────────── Admin moderation & taxonomy ─────────────────────────────

  async adminListProducts(
    query: AdminProductsQueryDto,
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const search = query.search?.trim();
    const where: Prisma.ProductWhereInput = {
      ...(query.status ? { status: query.status as ProductStatus } : {}),
      ...(query.businessId ? { businessId: query.businessId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: this.productInclude(false),
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
    ]);
    const rows = items as ProductRow[];
    const imageUrls = await this.resolveProductImageUrls(rows);
    return {
      items: rows.map((product) => this.toProductSummary(product, false, imageUrls)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async adminGetProduct(productId: string): Promise<SellerProductDetailDto> {
    const product = (await this.prisma.product.findUnique({
      where: { id: productId },
      include: this.productInclude(true),
    })) as ProductRow | null;
    if (!product) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    const imageUrls = await this.resolveProductImageUrls([product], true);
    return this.toSellerProductDetail(product, imageUrls);
  }

  async adminModerateProduct(
    productId: string,
    dto: ModerateProductDto,
    audit: CatalogAuditMeta,
  ): Promise<SellerProductDetailDto> {
    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    if (existing.status === ProductStatus.ARCHIVED) {
      throw new BadRequestException({
        code: 'CANNOT_MODERATE_ARCHIVED_PRODUCT',
        message: 'Archived products cannot be moderated',
      });
    }
    const note = dto.note?.trim() || null;
    if (dto.decision === 'REJECT' && !note) {
      throw new BadRequestException({
        code: 'MODERATION_NOTE_REQUIRED',
        message: 'A moderation note is required when rejecting a product',
      });
    }
    const nextStatus =
      dto.decision === 'APPROVE' ? ProductStatus.APPROVED : ProductStatus.REJECTED;
    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: {
        status: nextStatus,
        moderationNote: note,
        moderatedByUserId: audit.actorId,
        moderatedAt: new Date(),
      },
    });

    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: `PRODUCT_MODERATION_${dto.decision}`,
        resource: 'products',
        resourceId: productId,
        beforeState: { status: existing.status },
        afterState: { status: updated.status, note },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return this.adminGetProduct(productId);
  }

  async adminUpdateProductStatus(
    productId: string,
    dto: AdminUpdateProductStatusDto,
    audit: CatalogAuditMeta,
  ): Promise<SellerProductDetailDto> {
    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Product was not found',
      });
    }
    const target = dto.status as ProductStatus;
    const data: Prisma.ProductUncheckedUpdateInput = { status: target };
    if (target === ProductStatus.PUBLISHED) {
      if (existing.stockQty - existing.reservedQty <= 0) {
        throw new BadRequestException({
          code: 'PRODUCT_OUT_OF_STOCK',
          message: 'Cannot publish a product with no available stock',
        });
      }
      const business = await this.prisma.business.findUnique({ where: { id: existing.businessId } });
      if (!this.isBusinessPublic(business)) {
        throw new BadRequestException({
          code: 'BUSINESS_NOT_ELIGIBLE_FOR_PUBLICATION',
          message: 'Only verified and publicly active businesses can publish products',
        });
      }
      data.publishedAt = existing.publishedAt ?? new Date();
    }

    const updated = await this.prisma.product.update({ where: { id: productId }, data });
    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'ADMIN_PRODUCT_STATUS_UPDATED',
        resource: 'products',
        resourceId: productId,
        beforeState: { status: existing.status },
        afterState: { status: updated.status, reason: dto.reason?.trim() || null },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    return this.adminGetProduct(productId);
  }

  async adminListCategories(
    query: AdminCategoriesQueryDto,
  ): Promise<PaginatedResponse<CategoryDto>> {
    const skip = (query.page - 1) * query.limit;
    const search = query.search?.trim();
    const where: Prisma.CategoryWhereInput = {
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.parentId ? { parentId: query.parentId } : {}),
      ...(search
        ? {
            OR: [
              { nameEn: { contains: search, mode: 'insensitive' } },
              { nameSo: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.category.findMany({
        where,
        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.category.count({ where }),
    ]);
    return {
      items: items.map((category) => this.toCategoryDto(category)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  private async resolveUniqueCategorySlug(base: string, excludeId?: string): Promise<string> {
    let candidate = base;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const existing = await this.prisma.category.findUnique({ where: { slug: candidate } });
      if (!existing || existing.id === excludeId) return candidate;
      candidate = `${base}-${randomBytes(2).toString('hex')}`;
    }
    throw new ConflictException({
      code: 'SLUG_ALREADY_IN_USE',
      message: 'Category slug is already taken',
    });
  }

  private async assertNoCategoryCycle(categoryId: string, parentId: string): Promise<void> {
    if (categoryId === parentId) {
      throw new BadRequestException({
        code: 'CATEGORY_CANNOT_PARENT_SELF',
        message: 'A category cannot be its own parent',
      });
    }
    let cursor: string | null = parentId;
    for (let depth = 0; depth < 12 && cursor; depth += 1) {
      if (cursor === categoryId) {
        throw new BadRequestException({
          code: 'CATEGORY_CYCLE_DETECTED',
          message: 'Category hierarchy cannot contain a cycle',
        });
      }
      const node: Category | null = await this.prisma.category.findUnique({
        where: { id: cursor },
      });
      if (!node) {
        throw new BadRequestException({
          code: 'PARENT_CATEGORY_NOT_FOUND',
          message: 'Parent category was not found',
        });
      }
      cursor = node.parentId;
    }
  }

  async adminCreateCategory(dto: CreateCategoryDto, audit: CatalogAuditMeta): Promise<CategoryDto> {
    if (dto.parentId) {
      const parent = await this.prisma.category.findUnique({ where: { id: dto.parentId } });
      if (!parent) {
        throw new BadRequestException({
          code: 'PARENT_CATEGORY_NOT_FOUND',
          message: 'Parent category was not found',
        });
      }
    }
    await this.assertPublicAssetKey(dto.iconAssetKey);
    const slug = await this.resolveUniqueCategorySlug(this.buildSlug(dto.nameEn, dto.slug));
    const created = await this.prisma.category.create({
      data: {
        parentId: dto.parentId ?? null,
        slug,
        nameEn: dto.nameEn.trim(),
        nameSo: dto.nameSo.trim(),
        description: dto.description?.trim() || null,
        iconAssetKey: dto.iconAssetKey?.trim() || null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'CATEGORY_CREATED',
        resource: 'categories',
        resourceId: created.id,
        afterState: { slug: created.slug, nameEn: created.nameEn },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);
    return this.toCategoryDto(created);
  }

  async adminUpdateCategory(
    categoryId: string,
    dto: UpdateCategoryDto,
    audit: CatalogAuditMeta,
  ): Promise<CategoryDto> {
    const existing = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Category was not found',
      });
    }
    if (dto.parentId) {
      await this.assertNoCategoryCycle(categoryId, dto.parentId);
    }
    await this.assertPublicAssetKey(dto.iconAssetKey);
    const slug = dto.slug
      ? await this.resolveUniqueCategorySlug(this.buildSlug(dto.nameEn ?? existing.nameEn, dto.slug), categoryId)
      : undefined;

    const data: Prisma.CategoryUncheckedUpdateInput = {};
    if (dto.nameEn !== undefined) data.nameEn = dto.nameEn.trim();
    if (dto.nameSo !== undefined) data.nameSo = dto.nameSo.trim();
    if (slug !== undefined) data.slug = slug;
    if (dto.description !== undefined) data.description = dto.description?.trim() || null;
    if (dto.iconAssetKey !== undefined) data.iconAssetKey = dto.iconAssetKey?.trim() || null;
    if (dto.parentId !== undefined) data.parentId = dto.parentId ?? null;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const updated = await this.prisma.category.update({ where: { id: categoryId }, data });
    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'CATEGORY_UPDATED',
        resource: 'categories',
        resourceId: categoryId,
        beforeState: { slug: existing.slug, isActive: existing.isActive },
        afterState: { slug: updated.slug, isActive: updated.isActive },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);
    return this.toCategoryDto(updated);
  }

  async adminDeleteCategory(categoryId: string, audit: CatalogAuditMeta): Promise<{ deleted: true }> {
    const existing = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Category was not found',
      });
    }
    const [childCount, productCount] = await Promise.all([
      this.prisma.category.count({ where: { parentId: categoryId } }),
      this.prisma.product.count({ where: { categoryId } }),
    ]);
    if (childCount > 0) {
      throw new BadRequestException({
        code: 'CATEGORY_HAS_CHILDREN',
        message: 'Reassign or delete child categories before deleting this category',
      });
    }
    if (productCount > 0) {
      throw new BadRequestException({
        code: 'CATEGORY_HAS_PRODUCTS',
        message: 'Reassign products before deleting this category',
      });
    }
    await this.prisma.category.delete({ where: { id: categoryId } });
    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'CATEGORY_DELETED',
        resource: 'categories',
        resourceId: categoryId,
        beforeState: { slug: existing.slug, nameEn: existing.nameEn },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);
    return { deleted: true };
  }

  async adminListBrands(query: AdminBrandsQueryDto): Promise<PaginatedResponse<BrandDto>> {
    const skip = (query.page - 1) * query.limit;
    const search = query.search?.trim();
    const where: Prisma.BrandWhereInput = {
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.brand.findMany({
        where,
        orderBy: [{ name: 'asc' }],
        skip,
        take: query.limit,
      }),
      this.prisma.brand.count({ where }),
    ]);
    return {
      items: items.map((brand) => this.toBrandDto(brand)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  private async resolveUniqueBrandSlug(base: string, excludeId?: string): Promise<string> {
    let candidate = base;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const existing = await this.prisma.brand.findUnique({ where: { slug: candidate } });
      if (!existing || existing.id === excludeId) return candidate;
      candidate = `${base}-${randomBytes(2).toString('hex')}`;
    }
    throw new ConflictException({
      code: 'SLUG_ALREADY_IN_USE',
      message: 'Brand slug is already taken',
    });
  }

  async adminCreateBrand(dto: CreateBrandDto, audit: CatalogAuditMeta): Promise<BrandDto> {
    await this.assertPublicAssetKey(dto.logoAssetKey);
    const slug = await this.resolveUniqueBrandSlug(this.buildSlug(dto.name, dto.slug));
    const created = await this.prisma.brand.create({
      data: {
        slug,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        logoAssetKey: dto.logoAssetKey?.trim() || null,
        isVerified: dto.isVerified ?? false,
        isActive: dto.isActive ?? true,
      },
    });
    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'BRAND_CREATED',
        resource: 'brands',
        resourceId: created.id,
        afterState: { slug: created.slug, name: created.name },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);
    return this.toBrandDto(created);
  }

  async adminUpdateBrand(
    brandId: string,
    dto: UpdateBrandDto,
    audit: CatalogAuditMeta,
  ): Promise<BrandDto> {
    const existing = await this.prisma.brand.findUnique({ where: { id: brandId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'BRAND_NOT_FOUND',
        message: 'Brand was not found',
      });
    }
    await this.assertPublicAssetKey(dto.logoAssetKey);
    const slug = dto.slug
      ? await this.resolveUniqueBrandSlug(this.buildSlug(dto.name ?? existing.name, dto.slug), brandId)
      : undefined;

    const data: Prisma.BrandUncheckedUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (slug !== undefined) data.slug = slug;
    if (dto.description !== undefined) data.description = dto.description?.trim() || null;
    if (dto.logoAssetKey !== undefined) data.logoAssetKey = dto.logoAssetKey?.trim() || null;
    if (dto.isVerified !== undefined) data.isVerified = dto.isVerified;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const updated = await this.prisma.brand.update({ where: { id: brandId }, data });
    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'BRAND_UPDATED',
        resource: 'brands',
        resourceId: brandId,
        beforeState: { slug: existing.slug, isVerified: existing.isVerified },
        afterState: { slug: updated.slug, isVerified: updated.isVerified },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);
    return this.toBrandDto(updated);
  }

  async adminDeleteBrand(brandId: string, audit: CatalogAuditMeta): Promise<{ deleted: true }> {
    const existing = await this.prisma.brand.findUnique({ where: { id: brandId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'BRAND_NOT_FOUND',
        message: 'Brand was not found',
      });
    }
    const productCount = await this.prisma.product.count({ where: { brandId } });
    if (productCount > 0) {
      throw new BadRequestException({
        code: 'BRAND_HAS_PRODUCTS',
        message: 'Detach products before deleting this brand',
      });
    }
    await this.prisma.brand.delete({ where: { id: brandId } });
    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'BRAND_DELETED',
        resource: 'brands',
        resourceId: brandId,
        beforeState: { slug: existing.slug, name: existing.name },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);
    return { deleted: true };
  }
}
