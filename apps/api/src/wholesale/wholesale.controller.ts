import {
  Body,
  Controller,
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
  PaginatedResponse,
  ProductQuoteDto,
  ProductSummaryDto,
  RfqQuotationDto,
  RfqRequestDto,
  SupplierDetailDto,
  SupplierSummaryDto,
} from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PublicResponseCache } from '../common/response-cache.service';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import {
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
import { WholesaleService } from './wholesale.service';

@ApiTags('wholesale')
@Controller('wholesale')
export class PublicWholesaleController {
  constructor(
    private readonly service: WholesaleService,
    private readonly cache: PublicResponseCache,
  ) {}

  @Post('products/:productId/quote')
  @ApiOperation({
    summary:
      'Server-authoritative quote: unit price, bulk discount, MOQ and availability for a product',
  })
  quote(
    @Param('productId', new ParseUUIDPipe()) productId: string,
    @Body() dto: ProductQuoteInputDto,
  ): Promise<ProductQuoteDto> {
    return this.service.quoteProduct(productId, dto);
  }

  @Get('suppliers')
  @ApiOperation({ summary: 'Browse verified suppliers with optional channel, region and search filters' })
  listSuppliers(@Query() query: SuppliersQueryDto): Promise<PaginatedResponse<SupplierSummaryDto>> {
    return this.cache.getOrSet(`wholesale:suppliers:${JSON.stringify(query)}`, 60, () =>
      this.service.listSuppliers(query),
    );
  }

  @Get('suppliers/:slug')
  @ApiOperation({ summary: 'Fetch a verified supplier storefront profile by slug' })
  getSupplier(@Param('slug') slug: string): Promise<SupplierDetailDto> {
    return this.cache.getOrSet(`wholesale:supplier:${slug}`, 60, () =>
      this.service.getSupplierBySlug(slug),
    );
  }

  @Get('suppliers/:slug/products')
  @ApiOperation({ summary: 'List a supplier published products with channel filters' })
  listSupplierProducts(
    @Param('slug') slug: string,
    @Query() query: SupplierProductsQueryDto,
  ): Promise<PaginatedResponse<ProductSummaryDto>> {
    return this.cache.getOrSet(
      `wholesale:supplier:${slug}:products:${JSON.stringify(query)}`,
      60,
      () => this.service.listSupplierProducts(slug, query),
    );
  }
}

@ApiTags('buyer-rfq')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('buyer/rfqs')
export class BuyerRfqController {
  constructor(private readonly service: WholesaleService) {}

  @Post()
  @RequirePermissions('quotes.request')
  @ApiOperation({ summary: 'Raise a bulk request for quotation with a supplier' })
  create(@Body() dto: CreateRfqDto, @Req() req: RequestWithRbac): Promise<RfqRequestDto> {
    return this.service.createRfq(req.authUser!.id, req.ability!, dto);
  }

  @Get()
  @RequirePermissions('quotes.read')
  @ApiOperation({ summary: 'List the authenticated buyer quotation requests' })
  list(
    @Query() query: BuyerRfqQueryDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaginatedResponse<RfqRequestDto>> {
    return this.service.listBuyerRfqs(req.authUser!.id, query);
  }

  @Get(':rfqId')
  @RequirePermissions('quotes.read')
  @ApiOperation({ summary: 'Fetch a buyer quotation request with its supplier quotations' })
  get(
    @Param('rfqId', new ParseUUIDPipe()) rfqId: string,
    @Req() req: RequestWithRbac,
  ): Promise<RfqRequestDto> {
    return this.service.getBuyerRfq(rfqId, req.ability!);
  }

  @Patch(':rfqId/status')
  @RequirePermissions('quotes.request')
  @ApiOperation({ summary: 'Cancel or decline a buyer quotation request' })
  updateStatus(
    @Param('rfqId', new ParseUUIDPipe()) rfqId: string,
    @Body() dto: UpdateRfqStatusDto,
    @Req() req: RequestWithRbac,
  ): Promise<RfqRequestDto> {
    return this.service.updateBuyerRfqStatus(rfqId, req.ability!, dto);
  }
}

@ApiTags('buyer-quotations')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('buyer/quotations')
export class BuyerQuotationController {
  constructor(private readonly service: WholesaleService) {}

  @Patch(':quotationId/status')
  @RequirePermissions('quotes.read')
  @ApiOperation({ summary: 'Accept or decline a supplier quotation' })
  decide(
    @Param('quotationId', new ParseUUIDPipe()) quotationId: string,
    @Body() dto: UpdateQuotationStatusDto,
    @Req() req: RequestWithRbac,
  ): Promise<RfqQuotationDto> {
    return this.service.decideQuotation(req.authUser!.id, req.ability!, quotationId, dto);
  }
}

@ApiTags('seller-rfq')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('seller/rfqs')
export class SupplierRfqController {
  constructor(private readonly service: WholesaleService) {}

  @Get()
  @RequirePermissions('quotes.read')
  @ApiOperation({ summary: 'List quotation requests received by the authenticated supplier businesses' })
  list(
    @Query() query: SupplierRfqQueryDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaginatedResponse<RfqRequestDto>> {
    const scopedBusinessIds = Object.keys(req.accessControl?.businessScopes ?? {});
    return this.service.listSupplierRfqs(scopedBusinessIds, query);
  }

  @Get(':rfqId')
  @RequirePermissions('quotes.read')
  @ApiOperation({ summary: 'Fetch a received quotation request with competitor-free supplier view' })
  get(
    @Param('rfqId', new ParseUUIDPipe()) rfqId: string,
    @Req() req: RequestWithRbac,
  ): Promise<RfqRequestDto> {
    return this.service.getSupplierRfq(rfqId, req.ability!);
  }

  @Post(':rfqId/quotations')
  @RequirePermissions('quotes.respond')
  @ApiOperation({ summary: 'Respond to a received quotation request with a supplier quotation' })
  respond(
    @Param('rfqId', new ParseUUIDPipe()) rfqId: string,
    @Body() dto: CreateQuotationDto,
    @Req() req: RequestWithRbac,
  ): Promise<RfqQuotationDto> {
    return this.service.createQuotation(req.ability!, rfqId, dto);
  }
}

@ApiTags('seller-quotations')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('seller/quotations')
export class SupplierQuotationController {
  constructor(private readonly service: WholesaleService) {}

  @Patch(':quotationId/status')
  @RequirePermissions('quotes.respond')
  @ApiOperation({ summary: 'Withdraw a pending supplier quotation' })
  withdraw(
    @Param('quotationId', new ParseUUIDPipe()) quotationId: string,
    @Req() req: RequestWithRbac,
  ): Promise<RfqQuotationDto> {
    return this.service.withdrawQuotation(req.ability!, quotationId);
  }
}
