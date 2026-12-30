import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  PaginatedResponse,
  RestaurantProfileDto,
  SellerBusinessDetailDto,
  ShopProfileDto,
} from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import {
  AdminListBusinessesQueryDto,
  AdminUpdateBusinessVisibilityDto,
  PublicRestaurantsQueryDto,
  PublicShopsQueryDto,
  UpsertRestaurantProfileDto,
  UpsertShopProfileDto,
} from './dto/businesses.dto';
import { PublicResponseCache } from '../common/response-cache.service';
import { type BusinessAuditMeta, BusinessesService } from './businesses.service';

function extractAudit(req: RequestWithRbac): BusinessAuditMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    actorId: req.authUser!.id,
    actorRole: req.authUser!.accountType,
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('businesses')
@Controller('businesses')
export class PublicBusinessesController {
  constructor(
    private readonly service: BusinessesService,
    private readonly cache: PublicResponseCache,
  ) {}

  @Get('shops')
  @ApiOperation({ summary: 'List verified and publicly published retail/wholesale shops' })
  listShops(@Query() query: PublicShopsQueryDto): Promise<PaginatedResponse<ShopProfileDto>> {
    return this.cache.getOrSet(
      `biz:shops:${JSON.stringify(query)}`,
      60,
      () => this.service.listPublicShops(query),
    );
  }

  @Get('shops/:slug')
  @ApiOperation({ summary: 'Fetch a single verified and published shop storefront by slug' })
  getShop(@Param('slug') slug: string): Promise<ShopProfileDto> {
    return this.cache.getOrSet(
      `biz:shop:${slug}`,
      60,
      () => this.service.getPublicShopBySlug(slug),
    );
  }

  @Get('restaurants')
  @ApiOperation({ summary: 'List verified and publicly published restaurants' })
  listRestaurants(
    @Query() query: PublicRestaurantsQueryDto,
  ): Promise<PaginatedResponse<RestaurantProfileDto>> {
    return this.cache.getOrSet(
      `biz:restaurants:${JSON.stringify(query)}`,
      60,
      () => this.service.listPublicRestaurants(query),
    );
  }

  @Get('restaurants/:slug')
  @ApiOperation({ summary: 'Fetch a single verified and published restaurant storefront by slug' })
  getRestaurant(@Param('slug') slug: string): Promise<RestaurantProfileDto> {
    return this.cache.getOrSet(
      `biz:restaurant:${slug}`,
      60,
      () => this.service.getPublicRestaurantBySlug(slug),
    );
  }
}

@ApiTags('seller-businesses')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@RequirePermissions('shops.manage')
@Controller('seller/businesses')
export class SellerBusinessesController {
  constructor(private readonly service: BusinessesService) {}

  @Get()
  @ApiOperation({ summary: 'List verified or owned businesses for the authenticated seller' })
  listMine(@Req() req: RequestWithRbac): Promise<SellerBusinessDetailDto[]> {
    const scopedBusinessIds = Object.keys(req.accessControl?.businessScopes ?? {});
    return this.service.listMyBusinesses(req.authUser!.id, scopedBusinessIds);
  }

  @Get(':businessId')
  @ApiOperation({ summary: 'Fetch owned business details including shop and restaurant profiles' })
  getMine(
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Req() req: RequestWithRbac,
  ): Promise<SellerBusinessDetailDto> {
    return this.service.getMyBusiness(businessId, req.ability!);
  }

  @Put(':businessId/shop')
  @ApiOperation({ summary: 'Create or update Shop storefront profile with public eligibility checks' })
  upsertShop(
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Body() dto: UpsertShopProfileDto,
    @Req() req: RequestWithRbac,
  ): Promise<ShopProfileDto> {
    return this.service.upsertMyShopProfile(businessId, req.ability!, dto);
  }

  @Put(':businessId/restaurant')
  @ApiOperation({
    summary: 'Create or update Restaurant storefront profile with public eligibility checks',
  })
  upsertRestaurant(
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Body() dto: UpsertRestaurantProfileDto,
    @Req() req: RequestWithRbac,
  ): Promise<RestaurantProfileDto> {
    return this.service.upsertMyRestaurantProfile(businessId, req.ability!, dto);
  }
}

@ApiTags('admin-businesses')
@ApiBearerAuth()
@PortalScope('admin')
@UseGuards(AuthGuard, PoliciesGuard)
@RequirePermissions('sellers.verify')
@Controller('admin/businesses')
export class AdminBusinessesController {
  constructor(private readonly service: BusinessesService) {}

  @Get()
  @ApiOperation({ summary: 'List seller businesses and public visibility states (Admin Portal)' })
  listBusinesses(
    @Query() query: AdminListBusinessesQueryDto,
  ): Promise<PaginatedResponse<SellerBusinessDetailDto>> {
    return this.service.adminListBusinesses(query);
  }

  @Patch(':businessId/visibility')
  @ApiOperation({
    summary: 'Enable or disable public visibility for a business (automatically unpublishes storefronts when disabled)',
  })
  updateVisibility(
    @Param('businessId', new ParseUUIDPipe()) businessId: string,
    @Body() dto: AdminUpdateBusinessVisibilityDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerBusinessDetailDto> {
    return this.service.adminUpdateVisibility(businessId, dto, extractAudit(req));
  }
}
