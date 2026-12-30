import { randomBytes } from 'node:crypto';
import { subject } from '@casl/ability';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BusinessOperatingHours,
  PaginatedResponse,
  RestaurantProfileDto,
  SellerBusinessDetailDto,
  ShopProfileDto,
} from '@dukaamo/types';
import {
  BusinessType,
  MediaAccessMode,
  MediaAssetStatus,
  VerificationStatus,
  type Business,
  type Prisma,
  type RestaurantProfile,
  type ShopProfile,
} from '@prisma/client';
import { buildPaginationMeta } from '../common/pagination.dto';
import { resolvePublicMediaUrls } from '../media/public-media.util';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AppAbility } from '../rbac/casl-ability.factory';
import type {
  AdminListBusinessesQueryDto,
  AdminUpdateBusinessVisibilityDto,
  PublicRestaurantsQueryDto,
  PublicShopsQueryDto,
  UpsertRestaurantProfileDto,
  UpsertShopProfileDto,
} from './dto/businesses.dto';

export type BusinessAuditMeta = {
  actorId: string;
  actorRole: string;
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type BusinessWithProfiles = Business & {
  shopProfile: ShopProfile | null;
  restaurantProfile: RestaurantProfile | null;
};

type ShopWithBusiness = ShopProfile & {
  business: Business;
};

type RestaurantWithBusiness = RestaurantProfile & {
  business: Business;
};

function buildSlug(displayName: string, requestedSlug?: string): string {
  if (requestedSlug?.trim()) {
    return requestedSlug.trim().toLowerCase();
  }
  const base = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const suffix = randomBytes(2).toString('hex');
  return `${base || 'dukaamo-store'}-${suffix}`;
}

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformService: PlatformService,
  ) {}

  private toShopDto(
    shop: ShopProfile,
    business: Business,
    mediaUrls: ReadonlyMap<string, string> = new Map(),
  ): ShopProfileDto {
    return {
      id: shop.id,
      businessId: shop.businessId,
      displayName: shop.displayName,
      slug: shop.slug,
      tagline: shop.tagline,
      description: shop.description,
      logoAssetKey: shop.logoAssetKey,
      bannerAssetKey: shop.bannerAssetKey,
      logoUrl: shop.logoAssetKey ? (mediaUrls.get(shop.logoAssetKey) ?? null) : null,
      bannerUrl: shop.bannerAssetKey ? (mediaUrls.get(shop.bannerAssetKey) ?? null) : null,
      region: shop.region,
      city: shop.city,
      district: shop.district,
      addressLine: shop.addressLine,
      operatingHours: (shop.operatingHours ?? {}) as BusinessOperatingHours,
      returnPolicy: shop.returnPolicy,
      shippingPolicy: shop.shippingPolicy,
      supportsRetail: shop.supportsRetail,
      supportsWholesale: shop.supportsWholesale,
      isPublished: shop.isPublished,
      publishedAt: shop.publishedAt?.toISOString() ?? null,
      createdAt: shop.createdAt.toISOString(),
      updatedAt: shop.updatedAt.toISOString(),
      businessType: business.businessType,
      verificationStatus: business.verificationStatus,
      isPubliclyActive: business.isPubliclyActive,
    };
  }

  private toRestaurantDto(
    restaurant: RestaurantProfile,
    business: Business,
    mediaUrls: ReadonlyMap<string, string> = new Map(),
  ): RestaurantProfileDto {
    return {
      id: restaurant.id,
      businessId: restaurant.businessId,
      displayName: restaurant.displayName,
      slug: restaurant.slug,
      cuisineType: restaurant.cuisineType,
      description: restaurant.description,
      logoAssetKey: restaurant.logoAssetKey,
      bannerAssetKey: restaurant.bannerAssetKey,
      logoUrl: restaurant.logoAssetKey ? (mediaUrls.get(restaurant.logoAssetKey) ?? null) : null,
      bannerUrl: restaurant.bannerAssetKey
        ? (mediaUrls.get(restaurant.bannerAssetKey) ?? null)
        : null,
      region: restaurant.region,
      city: restaurant.city,
      district: restaurant.district,
      addressLine: restaurant.addressLine,
      operatingHours: (restaurant.operatingHours ?? {}) as BusinessOperatingHours,
      minOrderUsd: restaurant.minOrderUsd,
      prepTimeMinutes: restaurant.prepTimeMinutes,
      deliveryFeeNote: restaurant.deliveryFeeNote,
      isAcceptingOrders: restaurant.isAcceptingOrders,
      dineInAvailable: restaurant.dineInAvailable,
      takeawayAvailable: restaurant.takeawayAvailable,
      deliveryAvailable: restaurant.deliveryAvailable,
      isPublished: restaurant.isPublished,
      publishedAt: restaurant.publishedAt?.toISOString() ?? null,
      createdAt: restaurant.createdAt.toISOString(),
      updatedAt: restaurant.updatedAt.toISOString(),
      businessType: business.businessType,
      verificationStatus: business.verificationStatus,
      isPubliclyActive: business.isPubliclyActive,
    };
  }

  private toSellerBusinessDto(
    business: BusinessWithProfiles,
    mediaUrls: ReadonlyMap<string, string> = new Map(),
  ): SellerBusinessDetailDto {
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
      contactPhone: business.contactPhone,
      contactEmail: business.contactEmail,
      shop: business.shopProfile
        ? this.toShopDto(business.shopProfile, business, mediaUrls)
        : null,
      restaurant: business.restaurantProfile
        ? this.toRestaurantDto(business.restaurantProfile, business, mediaUrls)
        : null,
    };
  }

  private collectStorefrontAssetKeys(businesses: BusinessWithProfiles[]): (string | null)[] {
    return businesses.flatMap((business) => [
      business.shopProfile?.logoAssetKey ?? null,
      business.shopProfile?.bannerAssetKey ?? null,
      business.restaurantProfile?.logoAssetKey ?? null,
      business.restaurantProfile?.bannerAssetKey ?? null,
    ]);
  }

  private assertCanManageBusiness(ability: AppAbility, businessId: string): void {
    if (!ability.can('manage', subject('Business', { id: businessId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to manage this business',
      });
    }
  }

  private assertEligibleForPublication(business: Business): void {
    if (
      business.verificationStatus !== VerificationStatus.APPROVED ||
      !business.isPubliclyActive
    ) {
      throw new BadRequestException({
        code: 'BUSINESS_NOT_VERIFIED_FOR_PUBLICATION',
        message:
          'Only APPROVED and publicly active verified businesses can publish public storefronts',
      });
    }
  }

  private isPubliclyEligible(business: Business): boolean {
    return (
      business.verificationStatus === VerificationStatus.APPROVED && business.isPubliclyActive
    );
  }

  private async assertValidStorefrontAssetKey(
    business: Business,
    rawKey: string | undefined,
  ): Promise<void> {
    const key = rawKey?.trim();
    if (!key || !key.startsWith('dukaamo/')) {
      return;
    }
    const asset = await this.prisma.mediaAsset.findUnique({ where: { assetKey: key } });
    if (!asset) {
      throw new BadRequestException({
        code: 'MEDIA_ASSET_NOT_FOUND',
        message: 'Referenced Cloudinary storefront media asset does not exist',
      });
    }
    if (asset.accessMode !== MediaAccessMode.PUBLIC) {
      throw new BadRequestException({
        code: 'PRIVATE_ASSET_FORBIDDEN_ON_PUBLIC_PROFILE',
        message: 'Private or authenticated media assets cannot be attached to public storefronts',
      });
    }
    if (asset.status !== MediaAssetStatus.READY) {
      throw new BadRequestException({
        code: 'MEDIA_ASSET_NOT_READY',
        message: 'Storefront media upload must be confirmed before attaching',
      });
    }
    if (asset.businessId && asset.businessId !== business.id) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'Media asset belongs to a different business',
      });
    }
  }

  async listPublicShops(query: PublicShopsQueryDto): Promise<PaginatedResponse<ShopProfileDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.ShopProfileWhereInput = {
      isPublished: true,
      business: {
        verificationStatus: VerificationStatus.APPROVED,
        isPubliclyActive: true,
      },
      ...(query.city ? { city: query.city.trim() } : {}),
      ...(query.region ? { region: query.region.trim() } : {}),
      ...(query.wholesaleOnly ? { supportsWholesale: true } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { displayName: { contains: query.search.trim(), mode: 'insensitive' } },
              { tagline: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.shopProfile.findMany({
        where,
        include: { business: true },
        orderBy: { publishedAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.shopProfile.count({ where }),
    ]);

    const visibleItems = (items as ShopWithBusiness[]).filter(
      (item) => item.isPublished && this.isPubliclyEligible(item.business),
    );
    const mediaUrls = await resolvePublicMediaUrls(
      this.prisma,
      visibleItems.flatMap((item) => [item.logoAssetKey, item.bannerAssetKey]),
    );

    return {
      items: visibleItems.map((item) => this.toShopDto(item, item.business, mediaUrls)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getPublicShopBySlug(slug: string): Promise<ShopProfileDto> {
    const shop = (await this.prisma.shopProfile.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      include: { business: true },
    })) as ShopWithBusiness | null;

    if (!shop || !shop.isPublished || !this.isPubliclyEligible(shop.business)) {
      throw new NotFoundException({
        code: 'SHOP_NOT_FOUND',
        message: 'Verified published shop was not found',
      });
    }

    const mediaUrls = await resolvePublicMediaUrls(this.prisma, [
      shop.logoAssetKey,
      shop.bannerAssetKey,
    ]);
    return this.toShopDto(shop, shop.business, mediaUrls);
  }

  async listPublicRestaurants(
    query: PublicRestaurantsQueryDto,
  ): Promise<PaginatedResponse<RestaurantProfileDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.RestaurantProfileWhereInput = {
      isPublished: true,
      business: {
        verificationStatus: VerificationStatus.APPROVED,
        isPubliclyActive: true,
      },
      ...(query.city ? { city: query.city.trim() } : {}),
      ...(query.region ? { region: query.region.trim() } : {}),
      ...(query.cuisine
        ? { cuisineType: { contains: query.cuisine.trim(), mode: 'insensitive' } }
        : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { displayName: { contains: query.search.trim(), mode: 'insensitive' } },
              { cuisineType: { contains: query.search.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.restaurantProfile.findMany({
        where,
        include: { business: true },
        orderBy: { publishedAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.restaurantProfile.count({ where }),
    ]);

    const visibleItems = (items as RestaurantWithBusiness[]).filter(
      (item) => item.isPublished && this.isPubliclyEligible(item.business),
    );
    const mediaUrls = await resolvePublicMediaUrls(
      this.prisma,
      visibleItems.flatMap((item) => [item.logoAssetKey, item.bannerAssetKey]),
    );

    return {
      items: visibleItems.map((item) => this.toRestaurantDto(item, item.business, mediaUrls)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async getPublicRestaurantBySlug(slug: string): Promise<RestaurantProfileDto> {
    const restaurant = (await this.prisma.restaurantProfile.findUnique({
      where: { slug: slug.trim().toLowerCase() },
      include: { business: true },
    })) as RestaurantWithBusiness | null;

    if (
      !restaurant ||
      !restaurant.isPublished ||
      !this.isPubliclyEligible(restaurant.business)
    ) {
      throw new NotFoundException({
        code: 'RESTAURANT_NOT_FOUND',
        message: 'Verified published restaurant was not found',
      });
    }

    const mediaUrls = await resolvePublicMediaUrls(this.prisma, [
      restaurant.logoAssetKey,
      restaurant.bannerAssetKey,
    ]);
    return this.toRestaurantDto(restaurant, restaurant.business, mediaUrls);
  }

  async listMyBusinesses(
    userId: string,
    scopedBusinessIds: string[],
  ): Promise<SellerBusinessDetailDto[]> {
    const rows = (await this.prisma.business.findMany({
      where:
        scopedBusinessIds.length > 0
          ? {
              OR: [{ ownerUserId: userId }, { id: { in: scopedBusinessIds } }],
            }
          : { ownerUserId: userId },
      include: {
        shopProfile: true,
        restaurantProfile: true,
      },
      orderBy: { createdAt: 'desc' },
    })) as BusinessWithProfiles[];

    const mediaUrls = await resolvePublicMediaUrls(
      this.prisma,
      this.collectStorefrontAssetKeys(rows),
    );
    return rows.map((row) => this.toSellerBusinessDto(row, mediaUrls));
  }

  async getMyBusiness(
    businessId: string,
    ability: AppAbility,
  ): Promise<SellerBusinessDetailDto> {
    this.assertCanManageBusiness(ability, businessId);

    const row = (await this.prisma.business.findUnique({
      where: { id: businessId },
      include: {
        shopProfile: true,
        restaurantProfile: true,
      },
    })) as BusinessWithProfiles | null;

    if (!row) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business was not found',
      });
    }

    const mediaUrls = await resolvePublicMediaUrls(
      this.prisma,
      this.collectStorefrontAssetKeys([row]),
    );
    return this.toSellerBusinessDto(row, mediaUrls);
  }

  async upsertMyShopProfile(
    businessId: string,
    ability: AppAbility,
    dto: UpsertShopProfileDto,
  ): Promise<ShopProfileDto> {
    this.assertCanManageBusiness(ability, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: { shopProfile: true },
    });

    if (!business) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business was not found',
      });
    }

    if (business.businessType === BusinessType.RESTAURANT) {
      throw new BadRequestException({
        code: 'BUSINESS_TYPE_MISMATCH',
        message: 'RESTAURANT-only businesses manage restaurant profiles instead of shop storefronts',
      });
    }

    const supportsRetail = dto.supportsRetail ?? business.shopProfile?.supportsRetail ?? true;
    const supportsWholesale =
      dto.supportsWholesale ??
      business.shopProfile?.supportsWholesale ??
      (business.businessType === BusinessType.WHOLESALER);

    if (supportsWholesale && business.businessType === BusinessType.RETAIL_SHOP) {
      throw new BadRequestException({
        code: 'WHOLESALE_NOT_ENABLED_FOR_RETAIL_SHOP',
        message: 'Wholesale channel requires WHOLESALER or MULTI_CHANNEL verification',
      });
    }

    const desiredPublished = dto.isPublished ?? business.shopProfile?.isPublished ?? false;
    if (desiredPublished) {
      this.assertEligibleForPublication(business);
    }

    await Promise.all([
      this.assertValidStorefrontAssetKey(business, dto.logoAssetKey),
      this.assertValidStorefrontAssetKey(business, dto.bannerAssetKey),
    ]);

    const resolvedSlug = dto.slug
      ? dto.slug.trim().toLowerCase()
      : business.shopProfile?.slug ?? buildSlug(dto.displayName);

    const slugCollision = await this.prisma.shopProfile.findUnique({
      where: { slug: resolvedSlug },
    });
    if (slugCollision && slugCollision.businessId !== businessId) {
      throw new ConflictException({
        code: 'SLUG_ALREADY_IN_USE',
        message: 'Shop storefront slug is already taken',
      });
    }

    const publishedAt = desiredPublished
      ? business.shopProfile?.publishedAt ?? new Date()
      : null;

    const saved = business.shopProfile
      ? await this.prisma.shopProfile.update({
          where: { businessId },
          data: {
            displayName: dto.displayName.trim(),
            slug: resolvedSlug,
            tagline: dto.tagline !== undefined ? dto.tagline.trim() || null : undefined,
            description: dto.description !== undefined ? dto.description.trim() || null : undefined,
            logoAssetKey: dto.logoAssetKey !== undefined ? dto.logoAssetKey.trim() || null : undefined,
            bannerAssetKey:
              dto.bannerAssetKey !== undefined ? dto.bannerAssetKey.trim() || null : undefined,
            region: dto.region.trim(),
            city: dto.city.trim(),
            district: dto.district !== undefined ? dto.district.trim() || null : undefined,
            addressLine: dto.addressLine.trim(),
            operatingHours: (dto.operatingHours ?? business.shopProfile.operatingHours) as Prisma.InputJsonValue,
            returnPolicy: dto.returnPolicy !== undefined ? dto.returnPolicy.trim() || null : undefined,
            shippingPolicy:
              dto.shippingPolicy !== undefined ? dto.shippingPolicy.trim() || null : undefined,
            supportsRetail,
            supportsWholesale,
            isPublished: desiredPublished,
            publishedAt,
          },
        })
      : await this.prisma.shopProfile.create({
          data: {
            businessId,
            displayName: dto.displayName.trim(),
            slug: resolvedSlug,
            tagline: dto.tagline?.trim() || null,
            description: dto.description?.trim() || null,
            logoAssetKey: dto.logoAssetKey?.trim() || null,
            bannerAssetKey: dto.bannerAssetKey?.trim() || null,
            region: dto.region.trim(),
            city: dto.city.trim(),
            district: dto.district?.trim() || null,
            addressLine: dto.addressLine.trim(),
            operatingHours: (dto.operatingHours ?? {}) as Prisma.InputJsonValue,
            returnPolicy: dto.returnPolicy?.trim() || null,
            shippingPolicy: dto.shippingPolicy?.trim() || null,
            supportsRetail,
            supportsWholesale,
            isPublished: desiredPublished,
            publishedAt,
          },
        });

    const mediaUrls = await resolvePublicMediaUrls(this.prisma, [
      saved.logoAssetKey,
      saved.bannerAssetKey,
    ]);
    return this.toShopDto(saved, business, mediaUrls);
  }

  async upsertMyRestaurantProfile(
    businessId: string,
    ability: AppAbility,
    dto: UpsertRestaurantProfileDto,
  ): Promise<RestaurantProfileDto> {
    this.assertCanManageBusiness(ability, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      include: { restaurantProfile: true },
    });

    if (!business) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business was not found',
      });
    }

    if (
      business.businessType !== BusinessType.RESTAURANT &&
      business.businessType !== BusinessType.MULTI_CHANNEL
    ) {
      throw new BadRequestException({
        code: 'BUSINESS_TYPE_MISMATCH',
        message: 'Only RESTAURANT or MULTI_CHANNEL businesses can manage a restaurant profile',
      });
    }

    const desiredPublished = dto.isPublished ?? business.restaurantProfile?.isPublished ?? false;
    if (desiredPublished) {
      this.assertEligibleForPublication(business);
    }

    await Promise.all([
      this.assertValidStorefrontAssetKey(business, dto.logoAssetKey),
      this.assertValidStorefrontAssetKey(business, dto.bannerAssetKey),
    ]);

    const resolvedSlug = dto.slug
      ? dto.slug.trim().toLowerCase()
      : business.restaurantProfile?.slug ?? buildSlug(dto.displayName);

    const slugCollision = await this.prisma.restaurantProfile.findUnique({
      where: { slug: resolvedSlug },
    });
    if (slugCollision && slugCollision.businessId !== businessId) {
      throw new ConflictException({
        code: 'SLUG_ALREADY_IN_USE',
        message: 'Restaurant storefront slug is already taken',
      });
    }

    const publishedAt = desiredPublished
      ? business.restaurantProfile?.publishedAt ?? new Date()
      : null;

    const saved = business.restaurantProfile
      ? await this.prisma.restaurantProfile.update({
          where: { businessId },
          data: {
            displayName: dto.displayName.trim(),
            slug: resolvedSlug,
            cuisineType: dto.cuisineType.trim(),
            description: dto.description !== undefined ? dto.description.trim() || null : undefined,
            logoAssetKey: dto.logoAssetKey !== undefined ? dto.logoAssetKey.trim() || null : undefined,
            bannerAssetKey:
              dto.bannerAssetKey !== undefined ? dto.bannerAssetKey.trim() || null : undefined,
            region: dto.region.trim(),
            city: dto.city.trim(),
            district: dto.district !== undefined ? dto.district.trim() || null : undefined,
            addressLine: dto.addressLine.trim(),
            operatingHours: (dto.operatingHours ?? business.restaurantProfile.operatingHours) as Prisma.InputJsonValue,
            minOrderUsd: dto.minOrderUsd ?? business.restaurantProfile.minOrderUsd,
            prepTimeMinutes: dto.prepTimeMinutes ?? business.restaurantProfile.prepTimeMinutes,
            deliveryFeeNote:
              dto.deliveryFeeNote !== undefined ? dto.deliveryFeeNote.trim() || null : undefined,
            isAcceptingOrders:
              dto.isAcceptingOrders ?? business.restaurantProfile.isAcceptingOrders,
            dineInAvailable: dto.dineInAvailable ?? business.restaurantProfile.dineInAvailable,
            takeawayAvailable:
              dto.takeawayAvailable ?? business.restaurantProfile.takeawayAvailable,
            deliveryAvailable:
              dto.deliveryAvailable ?? business.restaurantProfile.deliveryAvailable,
            isPublished: desiredPublished,
            publishedAt,
          },
        })
      : await this.prisma.restaurantProfile.create({
          data: {
            businessId,
            displayName: dto.displayName.trim(),
            slug: resolvedSlug,
            cuisineType: dto.cuisineType.trim(),
            description: dto.description?.trim() || null,
            logoAssetKey: dto.logoAssetKey?.trim() || null,
            bannerAssetKey: dto.bannerAssetKey?.trim() || null,
            region: dto.region.trim(),
            city: dto.city.trim(),
            district: dto.district?.trim() || null,
            addressLine: dto.addressLine.trim(),
            operatingHours: (dto.operatingHours ?? {}) as Prisma.InputJsonValue,
            minOrderUsd: dto.minOrderUsd ?? 0,
            prepTimeMinutes: dto.prepTimeMinutes ?? 30,
            deliveryFeeNote: dto.deliveryFeeNote?.trim() || null,
            isAcceptingOrders: dto.isAcceptingOrders ?? true,
            dineInAvailable: dto.dineInAvailable ?? true,
            takeawayAvailable: dto.takeawayAvailable ?? true,
            deliveryAvailable: dto.deliveryAvailable ?? true,
            isPublished: desiredPublished,
            publishedAt,
          },
        });

    const mediaUrls = await resolvePublicMediaUrls(this.prisma, [
      saved.logoAssetKey,
      saved.bannerAssetKey,
    ]);
    return this.toRestaurantDto(saved, business, mediaUrls);
  }

  async adminListBusinesses(
    query: AdminListBusinessesQueryDto,
  ): Promise<PaginatedResponse<SellerBusinessDetailDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.BusinessWhereInput = {
      ...(query.verificationStatus
        ? { verificationStatus: query.verificationStatus as VerificationStatus }
        : {}),
      ...(query.isPubliclyActive !== undefined
        ? { isPubliclyActive: query.isPubliclyActive }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.business.findMany({
        where,
        include: { shopProfile: true, restaurantProfile: true },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.business.count({ where }),
    ]);

    const rows = items as BusinessWithProfiles[];
    const mediaUrls = await resolvePublicMediaUrls(
      this.prisma,
      this.collectStorefrontAssetKeys(rows),
    );

    return {
      items: rows.map((row) => this.toSellerBusinessDto(row, mediaUrls)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async adminUpdateVisibility(
    businessId: string,
    dto: AdminUpdateBusinessVisibilityDto,
    audit: BusinessAuditMeta,
  ): Promise<SellerBusinessDetailDto> {
    const existing = (await this.prisma.business.findUnique({
      where: { id: businessId },
      include: { shopProfile: true, restaurantProfile: true },
    })) as BusinessWithProfiles | null;

    if (!existing) {
      throw new NotFoundException({
        code: 'BUSINESS_NOT_FOUND',
        message: 'Business was not found',
      });
    }

    if (
      dto.isPubliclyActive &&
      existing.verificationStatus !== VerificationStatus.APPROVED
    ) {
      throw new BadRequestException({
        code: 'BUSINESS_NOT_VERIFIED_FOR_PUBLICATION',
        message: 'Cannot mark a non-APPROVED business as publicly active',
      });
    }

    const updated = (await this.prisma.$transaction(async (tx) => {
      await tx.business.update({
        where: { id: businessId },
        data: { isPubliclyActive: dto.isPubliclyActive },
      });

      if (!dto.isPubliclyActive) {
        if (existing.shopProfile?.isPublished) {
          await tx.shopProfile.update({
            where: { businessId },
            data: { isPublished: false },
          });
        }
        if (existing.restaurantProfile?.isPublished) {
          await tx.restaurantProfile.update({
            where: { businessId },
            data: { isPublished: false },
          });
        }
      }

      return tx.business.findUniqueOrThrow({
        where: { id: businessId },
        include: { shopProfile: true, restaurantProfile: true },
      });
    })) as BusinessWithProfiles;

    await this.platformService
      .recordAuditLog({
        actorId: audit.actorId,
        actorRole: audit.actorRole,
        action: 'ADMIN_BUSINESS_VISIBILITY_UPDATED',
        resource: 'businesses',
        resourceId: businessId,
        beforeState: { isPubliclyActive: existing.isPubliclyActive },
        afterState: {
          isPubliclyActive: updated.isPubliclyActive,
          reason: dto.reason?.trim() || null,
        },
        ipAddress: audit.ipAddress,
        userAgent: audit.userAgent,
        correlationId: audit.correlationId,
      })
      .catch(() => undefined);

    const mediaUrls = await resolvePublicMediaUrls(
      this.prisma,
      this.collectStorefrontAssetKeys([updated]),
    );
    return this.toSellerBusinessDto(updated, mediaUrls);
  }
}
