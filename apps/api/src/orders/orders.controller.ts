import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
  CheckoutResultDto,
  OrderDto,
  OrderSummaryDto,
  PaginatedResponse,
} from '@dukaamo/types';
import { AuthGuard, PortalScope } from '../auth/auth.guard';
import { PublicResponseCache } from '../common/response-cache.service';
import { PoliciesGuard, RequirePermissions, type RequestWithRbac } from '../rbac/policies.guard';
import {
  CheckoutDto,
  OrderCancelDto,
  OrderListQueryDto,
  OrderTransitionDto,
} from './dto/orders.dto';
import { OrdersService, type OrderAuditMeta } from './orders.service';

function extractAudit(req: RequestWithRbac): OrderAuditMeta {
  const forwarded = req.header('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : req.ip;
  return {
    ipAddress: ip,
    userAgent: req.header('user-agent')?.slice(0, 500),
    correlationId: req.correlationId,
  };
}

@ApiTags('orders')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('orders')
export class BuyerOrdersController {
  constructor(
    private readonly service: OrdersService,
    private readonly cache: PublicResponseCache,
  ) {}

  @Post('checkout')
  @RequirePermissions('orders.create')
  @ApiOperation({
    summary: 'Checkout the cart into seller-grouped orders with server-authoritative totals',
  })
  async checkout(@Body() dto: CheckoutDto, @Req() req: RequestWithRbac): Promise<CheckoutResultDto> {
    const userId = req.authUser!.id;
    const result = await this.service.checkout(userId, req.ability!, dto);
    this.cache.delete(`cart:${userId}`);
    return result;
  }

  @Get()
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'List the authenticated buyer orders' })
  list(
    @Query() query: OrderListQueryDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    return this.service.listBuyerOrders(req.authUser!.id, query);
  }

  @Get(':orderId')
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Fetch an owned order with items, snapshots and event history' })
  get(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Req() req: RequestWithRbac,
  ): Promise<OrderDto> {
    return this.service.getOrder(orderId, req.ability!);
  }

  @Post(':orderId/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('orders.create')
  @ApiOperation({ summary: 'Cancel an owned order or raise a cancellation request' })
  cancel(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Body() dto: OrderCancelDto,
    @Req() req: RequestWithRbac,
  ): Promise<OrderDto> {
    return this.service.cancelOrder(req.ability!, orderId, dto);
  }

  @Post(':orderId/confirm-delivery')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('orders.create')
  @ApiOperation({ summary: 'Confirm an owned order as delivered or completed' })
  confirmDelivery(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Req() req: RequestWithRbac,
  ): Promise<OrderDto> {
    return this.service.confirmDelivery(req.ability!, orderId);
  }
}

@ApiTags('seller-orders')
@ApiBearerAuth()
@PortalScope('marketplace')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('seller/orders')
export class SellerOrdersController {
  constructor(private readonly service: OrdersService) {}

  @Get()
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'List orders received by the authenticated seller businesses' })
  list(
    @Query() query: OrderListQueryDto,
    @Req() req: RequestWithRbac,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    const businessIds = Object.keys(req.accessControl?.businessScopes ?? {});
    return this.service.listSellerOrders(businessIds, query);
  }

  @Get(':orderId')
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Fetch a received order for fulfillment' })
  get(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Req() req: RequestWithRbac,
  ): Promise<OrderDto> {
    return this.service.getOrder(orderId, req.ability!);
  }

  @Patch(':orderId/status')
  @RequirePermissions('orders.fulfill')
  @ApiOperation({ summary: 'Advance a received order through the fulfillment lifecycle' })
  transition(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Body() dto: OrderTransitionDto,
    @Req() req: RequestWithRbac,
  ): Promise<OrderDto> {
    return this.service.transitionSellerOrder(req.ability!, orderId, dto);
  }
}

@ApiTags('admin-orders')
@ApiBearerAuth()
@PortalScope('admin')
@UseGuards(AuthGuard, PoliciesGuard)
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(private readonly service: OrdersService) {}

  @Get()
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'List all marketplace orders (Admin Portal)' })
  list(@Query() query: OrderListQueryDto): Promise<PaginatedResponse<OrderSummaryDto>> {
    return this.service.listAdminOrders(query);
  }

  @Get(':orderId')
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Inspect any order with items, snapshots and event history' })
  get(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Req() req: RequestWithRbac,
  ): Promise<OrderDto> {
    return this.service.getOrder(orderId, req.ability!);
  }

  @Patch(':orderId/status')
  @RequirePermissions('orders.manage_all')
  @ApiOperation({ summary: 'Force an order status transition for support intervention' })
  transition(
    @Param('orderId', new ParseUUIDPipe()) orderId: string,
    @Body() dto: OrderTransitionDto,
    @Req() req: RequestWithRbac,
  ): Promise<OrderDto> {
    return this.service.transitionAdminOrder(
      req.ability!,
      req.authUser!.id,
      req.authUser!.accountType,
      orderId,
      dto,
      extractAudit(req),
    );
  }
}
