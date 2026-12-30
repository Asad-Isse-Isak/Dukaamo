import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  BrandDto,
  CatalogDiscoveryFacetsDto,
  CatalogSearchSuggestionsDto,
  CategoryDetailDto,
  CategoryDto,
  PaginatedResponse,
  ProductDetailDto,
  ProductSummaryDto,
  SellerProductDetailDto,
} from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import { PublicResponseCache } from '../common/response-cache.service';
import { type CatalogAuditMeta, CatalogService } from './catalog.service';
import {
  AdjustInventoryDto,
  AdminBrandsQueryDto,
  AdminCategoriesQueryDto,
  AdminProductsQueryDto,
  AdminUpdateProductStatusDto,
  CatalogSuggestionsQueryDto,
  CreateBrandDto,
  CreateCategoryDto,
  CreateProductDto,
  DiscoveryFacetsQueryDto,
  ModerateProductDto,
  PublicBrandsQueryDto,
  PublicCategoriesQueryDto,
  PublicProductsQueryDto,
  SellerProductsQueryDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateSellerProductStatusDto,
} from './dto/catalog.dto';

function extractAudit(req: RequestWithRbac): CatalogAuditMeta {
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

@ApiTags('catalog')
@Controller('catalog')
export class PublicCatalogController {
  constructor(
    private readonly service: CatalogService,
    private readonly cache: PublicResponseCache,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'List active product categories for buyers' })
  listCategories(
    @Query() query: PublicCategoriesQueryDto,
  ): Promise<PaginatedResponse<CategoryDto>> {
    return this.cache.getOrSet(
      `catalog:categories:${JSON.stringify(query)}`,
      120,
      () => this.service.listPublicCategories(query),
    );
  }

  @Get('categories/:slug')
  @ApiOperation({ summary: 'Fetch an active category with parent and child navigation' })
  getCategory(@Param('slug') slug: string): Promise<CategoryDetailDto> {
    return this.cache.getOrSet(
      `catalog:category:${slug}`,
      120,
      () => this.service.getPublicCategoryBySlug(slug),
    );
  }

  @Get('brands')
  @ApiOperation({ summary: 'List active brands for buyers' })
  listBrands(@Query() query: PublicBrandsQueryDto): Promise<PaginatedResponse<BrandDto>> {
    return this.cache.getOrSet(
      `catalog:brands:${JSON.stringify(query)}`,
      120,
      () => this.service.listPublicBrands(query),
    );
  }

  @Get('products')
  @ApiOperation({ summary: 'Search and filter published products across the marketplace' })
  listProducts(
    @Query() query: PublicProductsQueryDto,
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    return this.cache.getOrSet(
      `catalog:products:${JSON.stringify(query)}`,
      45,
      () => this.service.listPublicProducts(query),
    );
  }

  @Get('products/:slug')
  @ApiOperation({ summary: 'Fetch a single published product detail by slug' })
  getProduct(@Param('slug') slug: string): Promise<ProductDetailDto> {
    return this.cache.getOrSet(
      `catalog:product:${slug}`,
      45,
      () => this.service.getPublicProductBySlug(slug),
    );
  }

  @Get('search/suggestions')
  @ApiOperation({ summary: 'Typeahead suggestions across published products, categories and brands' })
  suggest(@Query() query: CatalogSuggestionsQueryDto): Promise<CatalogSearchSuggestionsDto> {
    return this.cache.getOrSet(
      `catalog:suggest:${query.q}:${query.limit ?? 8}`,
      30,
      () => this.service.suggestSearch(query.q, query.limit),
    );
  }

  @Get('search/facets')
  @ApiOperation({ summary: 'Discovery facets (categories, brands, channels, availability, price)' })
  facets(@Query() query: DiscoveryFacetsQueryDto): Promise<CatalogDiscoveryFacetsDto> {
    return this.cache.getOrSet(
      `catalog:facets:${JSON.stringify(query)}`,
      45,
      () => this.service.discoveryFacets(query),
    );
  }
}

@ApiTags('seller-catalog')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@RequirePermissions('products.write')
@Controller('seller/products')
export class SellerCatalogController {
  constructor(private readonly service: CatalogService) {}

  @Get()
  @ApiOperation({ summary: 'List products belonging to the authenticated seller businesses' })
  listMine(
    @Query() query: SellerProductsQueryDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    const scopedBusinessIds = Object.keys(req.accessControl?.businessScopes ?? {});
    return this.service.listSellerProducts(scopedBusinessIds, query);
  }

  @Get(':productId')
  @ApiOperation({ summary: 'Fetch a seller-owned product with variants, attributes and images' })
  getMine(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Req() req: RequestWithRbac,
  ): Promise<SellerProductDetailDto> {
    return this.service.getSellerProduct(productId, req.ability!);
  }

  @Post()
  @ApiOperation({ summary: 'Create a product draft for a seller-owned business' })
  create(
    @Body() dto: CreateProductDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerProductDetailDto> {
    return this.service.createSellerProduct(req.ability!, dto);
  }

  @Patch(':productId')
  @ApiOperation({ summary: 'Update a seller-owned product draft or listing' })
  update(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: UpdateProductDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerProductDetailDto> {
    return this.service.updateSellerProduct(productId, req.ability!, dto);
  }

  @Patch(':productId/status')
  @ApiOperation({ summary: 'Advance the product workflow status (submit, publish, pause, archive)' })
  updateStatus(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: UpdateSellerProductStatusDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerProductDetailDto> {
    return this.service.updateSellerProductStatus(productId, req.ability!, dto);
  }

  @Patch(':productId/inventory')
  @ApiOperation({ summary: 'Adjust stock and low-stock threshold with reservation safeguards' })
  adjustInventory(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: AdjustInventoryDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerProductDetailDto> {
    return this.service.adjustSellerInventory(productId, req.ability!, dto);
  }

  @Delete(':productId')
  @ApiOperation({ summary: 'Delete an archived or draft seller-owned product' })
  remove(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Req() req: RequestWithRbac,
  ): Promise<{ deleted: true }> {
    return this.service.deleteSellerProduct(productId, req.ability!);
  }
}

@ApiTags('admin-catalog')
@ApiBearerAuth()
@PortalScope('admin')
@UseGuards(AuthGuard, PoliciesGuard)
@RequirePermissions('products.moderate')
@Controller('admin/catalog')
export class AdminCatalogController {
  constructor(private readonly service: CatalogService) {}

  @Get('products')
  @ApiOperation({ summary: 'List all marketplace products with moderation filters' })
  listProducts(@Query() query: AdminProductsQueryDto): Promise<PaginatedResponse<ProductSummaryDto>> {
    return this.service.adminListProducts(query);
  }

  @Get('products/:productId')
  @ApiOperation({ summary: 'Fetch any product with full catalog detail for moderation review' })
  getProduct(
    @Param('productId', new ParseUUIDPipe()) productId: string,
  ): Promise<SellerProductDetailDto> {
    return this.service.adminGetProduct(productId);
  }

  @Patch('products/:productId/moderate')
  @ApiOperation({ summary: 'Approve or reject a submitted product with an audit trail' })
  moderate(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: ModerateProductDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerProductDetailDto> {
    return this.service.adminModerateProduct(productId, dto, extractAudit(req));
  }

  @Patch('products/:productId/status')
  @ApiOperation({ summary: 'Force a product status (publish, pause, archive) with an audit trail' })
  updateStatus(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: AdminUpdateProductStatusDto,
    @Req() req: RequestWithRbac,
  ): Promise<SellerProductDetailDto> {
    return this.service.adminUpdateProductStatus(productId, dto, extractAudit(req));
  }

  @Get('categories')
  @RequirePermissions('categories.manage')
  @ApiOperation({ summary: 'List all categories including inactive ones (Admin Portal)' })
  listCategories(
    @Query() query: AdminCategoriesQueryDto,
  ): Promise<PaginatedResponse<CategoryDto>> {
    return this.service.adminListCategories(query);
  }

  @Post('categories')
  @RequirePermissions('categories.manage')
  @ApiOperation({ summary: 'Create a bilingual catalog category with hierarchy safeguards' })
  createCategory(
    @Body() dto: CreateCategoryDto,
    @Req() req: RequestWithRbac,
  ): Promise<CategoryDto> {
    return this.service.adminCreateCategory(dto, extractAudit(req));
  }

  @Patch('categories/:categoryId')
  @RequirePermissions('categories.manage')
  @ApiOperation({ summary: 'Update a category, preventing hierarchy cycles' })
  updateCategory(
    @Param('categoryId', new ParseUUIDPipe()) categoryId: string,
    @Body() dto: UpdateCategoryDto,
    @Req() req: RequestWithRbac,
  ): Promise<CategoryDto> {
    return this.service.adminUpdateCategory(categoryId, dto, extractAudit(req));
  }

  @Delete('categories/:categoryId')
  @RequirePermissions('categories.manage')
  @ApiOperation({ summary: 'Delete an unused category (no children or products)' })
  deleteCategory(
    @Param('categoryId', new ParseUUIDPipe()) categoryId: string,
    @Req() req: RequestWithRbac,
  ): Promise<{ deleted: true }> {
    return this.service.adminDeleteCategory(categoryId, extractAudit(req));
  }

  @Get('brands')
  @RequirePermissions('brands.manage')
  @ApiOperation({ summary: 'List all brands including inactive ones (Admin Portal)' })
  listBrands(@Query() query: AdminBrandsQueryDto): Promise<PaginatedResponse<BrandDto>> {
    return this.service.adminListBrands(query);
  }

  @Post('brands')
  @RequirePermissions('brands.manage')
  @ApiOperation({ summary: 'Create a brand catalog entry' })
  createBrand(@Body() dto: CreateBrandDto, @Req() req: RequestWithRbac): Promise<BrandDto> {
    return this.service.adminCreateBrand(dto, extractAudit(req));
  }

  @Patch('brands/:brandId')
  @RequirePermissions('brands.manage')
  @ApiOperation({ summary: 'Update a brand catalog entry' })
  updateBrand(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Body() dto: UpdateBrandDto,
    @Req() req: RequestWithRbac,
  ): Promise<BrandDto> {
    return this.service.adminUpdateBrand(brandId, dto, extractAudit(req));
  }

  @Delete('brands/:brandId')
  @RequirePermissions('brands.manage')
  @ApiOperation({ summary: 'Delete an unused brand (no referencing products)' })
  deleteBrand(
    @Param('brandId', new ParseUUIDPipe()) brandId: string,
    @Req() req: RequestWithRbac,
  ): Promise<{ deleted: true }> {
    return this.service.adminDeleteBrand(brandId, extractAudit(req));
  }
}
