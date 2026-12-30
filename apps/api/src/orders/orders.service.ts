import { subject } from '@casl/ability';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CheckoutResultDto,
  OrderDeliveryAddressDto,
  OrderDto,
  OrderEventDto,
  OrderItemDto,
  OrderStatus,
  OrderSummaryDto,
  PaginatedResponse,
  ProductChannel,
} from '@dukaamo/types';
import {
  CartItemChannel,
  type Address,
  type Business,
  type CartItem,
  type Order,
  type OrderEvent,
  type OrderItem,
  OrderStatus as PrismaOrderStatus,
  type Prisma,
  type Product,
  type ProductImage,
  type ProductVariant,
  ProductStatus,
  VerificationStatus,
} from '@prisma/client';
import { PricingEngine } from '../catalog/pricing.engine';
import { buildPaginationMeta } from '../common/pagination.dto';
import { LedgerService } from '../ledger/ledger.service';
import { PlatformService } from '../platform/platform.service';
import { PrismaService } from '../prisma/prisma.service';
import type { AppAbility, AppAction } from '../rbac/casl-ability.factory';
import type {
  CheckoutDto,
  OrderCancelDto,
  OrderListQueryDto,
  OrderTransitionDto,
} from './dto/orders.dto';

export type OrderAuditMeta = {
  ipAddress?: string;
  userAgent?: string;
  correlationId?: string;
};

type OrderProduct = Product & {
  images?: ProductImage[];
  variants?: ProductVariant[];
  business?: Business | null;
};

type CartItemWithProduct = CartItem & { product: OrderProduct };

type OrderWithRelations = Order & {
  business?: Business | null;
  buyer?: { fullName: string } | null;
  items?: OrderItem[];
  events?: OrderEvent[];
};

type OrderWithBusiness = Order & { business?: { displayName: string } | null };

/**
 * Allowed order status transitions (DOMAIN_MODEL §6). Every transition is
 * authorized (CASL) and appended to the OrderEvent audit log.
 */
const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING_PAYMENT: ['PAYMENT_PROCESSING', 'PAID', 'CANCELLED'],
  PAYMENT_PROCESSING: ['PAID', 'CANCELLED'],
  PAID: ['CONFIRMED', 'CANCELLATION_REQUESTED', 'CANCELLED', 'REFUND_PENDING'],
  CONFIRMED: ['PROCESSING', 'CANCELLATION_REQUESTED', 'REFUND_PENDING'],
  PROCESSING: ['READY_FOR_DELIVERY', 'SHIPPED', 'CANCELLATION_REQUESTED', 'REFUND_PENDING'],
  READY_FOR_DELIVERY: ['SHIPPED', 'CANCELLATION_REQUESTED', 'REFUND_PENDING'],
  SHIPPED: ['DELIVERED', 'REFUND_PENDING', 'DISPUTED'],
  DELIVERED: ['COMPLETED', 'REFUND_PENDING', 'DISPUTED'],
  COMPLETED: ['REFUND_PENDING', 'DISPUTED'],
  CANCELLATION_REQUESTED: ['CANCELLED', 'CONFIRMED', 'PROCESSING'],
  CANCELLED: [],
  REFUND_PENDING: ['REFUNDED'],
  REFUNDED: [],
  DISPUTED: ['REFUND_PENDING', 'COMPLETED', 'CANCELLED'],
};

/** Buyer-initiated cancellations resolve to one of these targets. */
const BUYER_CANCEL_TARGETS: readonly OrderStatus[] = ['CANCELLED', 'CANCELLATION_REQUESTED'];
/** Buyer delivery confirmation targets. */
const BUYER_CONFIRM_TARGETS: readonly OrderStatus[] = ['DELIVERED', 'COMPLETED'];
/** Statuses a seller may move an order into during fulfillment. */
const SELLER_TARGETS: readonly OrderStatus[] = [
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_DELIVERY',
  'SHIPPED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];

/** Order statuses a buyer may cancel outright (pre-fulfillment). */
const BUYER_DIRECT_CANCEL_FROM: readonly OrderStatus[] = [
  'PENDING_PAYMENT',
  'PAYMENT_PROCESSING',
  'PAID',
  'CONFIRMED',
];

const TERMINAL_STATUSES: readonly OrderStatus[] = ['CANCELLED', 'REFUNDED'];

type PricedLine = {
  productId: string;
  variantId: string | null;
  productSlug: string;
  productName: string;
  variantName: string | null;
  imageAssetKey: string | null;
  businessId: string;
  channel: ProductChannel;
  quantity: number;
  unitPrice: number;
  listUnitPrice: number;
  bulkDiscountPercent: number;
  lineTotal: number;
  currency: string;
};

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricingEngine: PricingEngine,
    private readonly platformService: PlatformService,
    private readonly ledger: LedgerService,
  ) {}

  // ───────────────────────────── Shared helpers ─────────────────────────────

  private round2(value: number): number {
    return this.pricingEngine.round2(value);
  }

  private isBusinessPublic(business: Business | null | undefined): boolean {
    return Boolean(
      business &&
        business.verificationStatus === VerificationStatus.APPROVED &&
        business.isPubliclyActive,
    );
  }

  private productInclude(): Prisma.ProductInclude {
    return {
      images: { orderBy: { sortOrder: 'asc' } },
      variants: true,
      business: true,
    };
  }

  private primaryImageKey(product: OrderProduct): string | null {
    const images = product.images ?? [];
    if (images.length === 0) return null;
    const primary = images.find((image) => image.isPrimary);
    return (primary ?? images[0]).assetKey;
  }

  private fromDbChannel(channel: CartItemChannel): ProductChannel {
    return channel === CartItemChannel.WHOLESALE ? 'wholesale' : 'retail';
  }

  private generateOrderNumber(): string {
    const now = new Date();
    const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
      now.getUTCDate(),
    ).padStart(2, '0')}`;
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0');
    return `DK-${ymd}-${rand}`;
  }

  private toAddressSnapshot(address: Address): OrderDeliveryAddressDto {
    return {
      label: address.label,
      recipientName: address.recipientName,
      phone: address.phone,
      countryCode: address.countryCode,
      region: address.region,
      city: address.city,
      district: address.district,
      streetAddress: address.streetAddress,
      landmark: address.landmark,
      postalCode: address.postalCode,
    };
  }

  private parseAddressSnapshot(value: Prisma.JsonValue | null): OrderDeliveryAddressDto | null {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value as unknown as OrderDeliveryAddressDto;
  }

  private orderInclude(): Prisma.OrderInclude {
    return {
      business: true,
      buyer: { select: { fullName: true } },
      items: { orderBy: { createdAt: 'asc' } },
      events: { orderBy: { createdAt: 'asc' } },
    };
  }

  private async loadOrderWithRelations(orderId: string): Promise<OrderWithRelations> {
    const order = (await this.prisma.order.findUnique({
      where: { id: orderId },
      include: this.orderInclude(),
    })) as OrderWithRelations | null;
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order was not found' });
    }
    return order;
  }

  private toItemDto(item: OrderItem): OrderItemDto {
    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productSlug: item.productSlug,
      productName: item.productName,
      variantName: item.variantName,
      imageAssetKey: item.imageAssetKey,
      businessId: item.businessId,
      channel: this.fromDbChannel(item.channel),
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      listUnitPrice: Number(item.listUnitPrice),
      bulkDiscountPercent: Number(item.bulkDiscountPercent),
      lineTotal: Number(item.lineTotal),
      currency: item.currency,
    };
  }

  private toEventDto(event: OrderEvent): OrderEventDto {
    return {
      id: event.id,
      fromStatus: event.fromStatus as OrderStatus | null,
      toStatus: event.toStatus as OrderStatus,
      actorId: event.actorId,
      actorRole: event.actorRole,
      note: event.note,
      createdAt: event.createdAt.toISOString(),
    };
  }

  private toSummaryDto(order: OrderWithBusiness): OrderSummaryDto {
    const status = order.status as OrderStatus;
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      buyerId: order.buyerId,
      businessId: order.businessId,
      businessName: order.business?.displayName ?? '',
      status,
      allowedTransitions: ORDER_TRANSITIONS[status] ?? [],
      currency: order.currency,
      subtotal: Number(order.subtotal),
      discountTotal: Number(order.discountTotal),
      totalAmount: Number(order.totalAmount),
      itemCount: order.itemCount,
      placedAt: order.placedAt.toISOString(),
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
    };
  }

  private toOrderDto(order: OrderWithRelations): OrderDto {
    return {
      ...this.toSummaryDto(order),
      buyerName: order.buyer?.fullName ?? '',
      note: order.note,
      deliveryAddress: this.parseAddressSnapshot(order.deliveryAddressSnapshot),
      items: (order.items ?? []).map((item) => this.toItemDto(item)),
      events: (order.events ?? []).map((event) => this.toEventDto(event)),
    };
  }

  private async loadOrderDto(orderId: string): Promise<OrderDto> {
    return this.toOrderDto(await this.loadOrderWithRelations(orderId));
  }

  // ───────────────────────────── Checkout ─────────────────────────────

  async checkout(
    buyerId: string,
    ability: AppAbility,
    dto: CheckoutDto,
  ): Promise<CheckoutResultDto> {
    if (!ability.can('create', subject('Order', { buyerId }))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to place orders',
      });
    }

    const cart = await this.prisma.cart.findUnique({
      where: { userId: buyerId },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
          include: { product: { include: this.productInclude() } },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException({
        code: 'CART_EMPTY',
        message: 'Your cart is empty',
      });
    }

    const deliveryAddressId = dto.deliveryAddressId ?? null;
    const address = deliveryAddressId
      ? await this.prisma.address.findFirst({ where: { id: deliveryAddressId, userId: buyerId } })
      : await this.prisma.address.findFirst({
          where: { userId: buyerId },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        });
    if (deliveryAddressId && !address) {
      throw new BadRequestException({
        code: 'ADDRESS_NOT_FOUND',
        message: 'The selected delivery address was not found',
      });
    }
    const addressSnapshot = address ? this.toAddressSnapshot(address) : null;

    // Server-authoritative validation: every line is re-priced and stock-checked.
    const lines: PricedLine[] = [];
    const issues: string[] = [];
    for (const item of cart.items as CartItemWithProduct[]) {
      const product = item.product;
      const channel = this.fromDbChannel(item.channel);
      if (product.status !== ProductStatus.PUBLISHED || !this.isBusinessPublic(product.business)) {
        issues.push(`${product.name}: PRODUCT_UNAVAILABLE`);
        continue;
      }
      try {
        const quote = this.pricingEngine.buildQuote(
          product,
          channel,
          item.quantity,
          item.variantId,
        );
        if (!quote.inStock) {
          issues.push(`${product.name}: INSUFFICIENT_STOCK`);
          continue;
        }
        const variant = item.variantId
          ? (product.variants ?? []).find((candidate) => candidate.id === item.variantId) ?? null
          : null;
        lines.push({
          productId: product.id,
          variantId: item.variantId,
          productSlug: product.slug,
          productName: product.name,
          variantName: variant?.name ?? null,
          imageAssetKey: this.primaryImageKey(product),
          businessId: product.businessId,
          channel,
          quantity: item.quantity,
          unitPrice: quote.unitPrice,
          listUnitPrice: quote.listUnitPrice,
          bulkDiscountPercent: quote.bulkDiscountPercent,
          lineTotal: quote.subtotal,
          currency: quote.currency,
        });
      } catch (error) {
        const code =
          error instanceof BadRequestException
            ? (error.getResponse() as { code?: string })?.code
            : undefined;
        issues.push(`${product.name}: ${code ?? 'PRICE_NOT_AVAILABLE'}`);
      }
    }

    if (issues.length > 0) {
      throw new BadRequestException({
        code: 'CART_HAS_ISSUES',
        message: 'Some items in your cart are no longer available for purchase',
        details: { issues },
      });
    }

    const groups = new Map<string, PricedLine[]>();
    for (const line of lines) {
      const bucket = groups.get(line.businessId) ?? [];
      bucket.push(line);
      groups.set(line.businessId, bucket);
    }

    const requestedCoupon = dto.couponCode?.trim().toUpperCase() || null;
    const groupEntries = Array.from(groups.entries());
    const groupSubtotals = groupEntries.map(([, businessLines]) =>
      this.round2(businessLines.reduce((sum, line) => sum + line.lineTotal, 0)),
    );
    const cartSubtotal = this.round2(groupSubtotals.reduce((sum, s) => sum + s, 0));

    const createdIds: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      let appliedCouponCode: string | null = null;
      let totalCouponDiscount = 0;

      if (requestedCoupon) {
        const promoRow = await tx.platformSetting.findUnique({
          where: { key: 'marketing.promotions' },
        });
        const promoList = Array.isArray(promoRow?.value)
          ? (promoRow.value as Array<Record<string, unknown>>)
          : [];
        const now = Date.now();
        const promoIdx = promoList.findIndex(
          (p) => String(p.code ?? '').toUpperCase() === requestedCoupon,
        );
        const promo = promoIdx >= 0 ? promoList[promoIdx] : null;
        const isExpired =
          promo?.expiresAt && new Date(String(promo.expiresAt)).getTime() <= now;
        const maxUses =
          promo && typeof promo.maxUses === 'number' ? promo.maxUses : null;
        const usedCount =
          promo && typeof promo.usedCount === 'number' ? promo.usedCount : 0;
        const minOrderAmount =
          promo && typeof promo.minOrderAmount === 'number' ? promo.minOrderAmount : 0;

        if (!promo || promo.active !== true || isExpired) {
          throw new BadRequestException({
            code: 'INVALID_COUPON',
            message: 'Coupon code is invalid or expired',
          });
        }
        if (maxUses !== null && usedCount >= maxUses) {
          throw new BadRequestException({
            code: 'COUPON_LIMIT_REACHED',
            message: 'This coupon has reached its maximum usage limit',
          });
        }
        if (cartSubtotal < minOrderAmount) {
          throw new BadRequestException({
            code: 'COUPON_MIN_ORDER_NOT_MET',
            message: `Minimum order of $${minOrderAmount.toFixed(2)} required for coupon ${requestedCoupon}`,
          });
        }

        const discountValue = Number(promo.discountValue ?? 0);
        const rawDiscount =
          promo.discountType === 'PERCENT'
            ? (cartSubtotal * discountValue) / 100
            : discountValue;
        totalCouponDiscount = this.round2(Math.min(cartSubtotal, Math.max(0, rawDiscount)));
        appliedCouponCode = String(promo.code ?? requestedCoupon).toUpperCase();

        const nextPromoList = promoList.map((entry, idx) =>
          idx === promoIdx ? { ...entry, usedCount: usedCount + 1 } : entry,
        );
        await tx.platformSetting.upsert({
          where: { key: 'marketing.promotions' },
          create: {
            key: 'marketing.promotions',
            value: nextPromoList as unknown as Prisma.InputJsonValue,
            isPublic: false,
            description: 'Platform promotional codes and coupons',
            updatedBy: buyerId,
          },
          update: {
            value: nextPromoList as unknown as Prisma.InputJsonValue,
            updatedBy: buyerId,
          },
        });
      }

      let allocatedCoupon = 0;
      for (let i = 0; i < groupEntries.length; i++) {
        const [businessId, businessLines] = groupEntries[i];
        const subtotal = groupSubtotals[i];
        const bulkDiscount = this.round2(
          businessLines.reduce(
            (sum, line) => sum + (line.listUnitPrice - line.unitPrice) * line.quantity,
            0,
          ),
        );
        let groupCouponDiscount = 0;
        if (totalCouponDiscount > 0 && cartSubtotal > 0) {
          if (i === groupEntries.length - 1) {
            groupCouponDiscount = this.round2(
              Math.min(subtotal, Math.max(0, totalCouponDiscount - allocatedCoupon)),
            );
          } else {
            groupCouponDiscount = this.round2(
              Math.min(subtotal, (subtotal / cartSubtotal) * totalCouponDiscount),
            );
            allocatedCoupon = this.round2(allocatedCoupon + groupCouponDiscount);
          }
        }
        const discountTotal = this.round2(bulkDiscount + groupCouponDiscount);
        const totalAmount = this.round2(Math.max(0, subtotal - groupCouponDiscount));
        const itemCount = businessLines.reduce((sum, line) => sum + line.quantity, 0);
        const orderEventNote =
          appliedCouponCode && groupCouponDiscount > 0
            ? `Order placed · Coupon ${appliedCouponCode} (-$${groupCouponDiscount.toFixed(2)})`
            : 'Order placed';

        const order = await tx.order.create({
          data: {
            orderNumber: this.generateOrderNumber(),
            buyerId,
            businessId,
            status: PrismaOrderStatus.PENDING_PAYMENT,
            currency: businessLines[0].currency,
            subtotal,
            discountTotal,
            totalAmount,
            itemCount,
            deliveryAddressId: address?.id ?? null,
            deliveryAddressSnapshot: addressSnapshot
              ? (addressSnapshot as unknown as Prisma.InputJsonValue)
              : undefined,
            note: dto.note?.trim() || null,
            items: {
              create: businessLines.map((line) => ({
                productId: line.productId,
                variantId: line.variantId,
                productSlug: line.productSlug,
                productName: line.productName,
                variantName: line.variantName,
                imageAssetKey: line.imageAssetKey,
                businessId: line.businessId,
                channel:
                  line.channel === 'wholesale'
                    ? CartItemChannel.WHOLESALE
                    : CartItemChannel.RETAIL,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                listUnitPrice: line.listUnitPrice,
                bulkDiscountPercent: line.bulkDiscountPercent,
                lineTotal: line.lineTotal,
                currency: line.currency,
              })),
            },
            events: {
              create: {
                fromStatus: null,
                toStatus: PrismaOrderStatus.PENDING_PAYMENT,
                actorId: buyerId,
                actorRole: 'CUSTOMER',
                note: orderEventNote,
              },
            },
          },
        });
        createdIds.push(order.id);
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      await tx.cart.update({ where: { id: cart.id }, data: { updatedAt: new Date() } });
    });

    const orders = await Promise.all(createdIds.map((id) => this.loadOrderDto(id)));
    return { orders };
  }

  // ───────────────────────────── Buyer reads ─────────────────────────────

  async listBuyerOrders(
    buyerId: string,
    query: OrderListQueryDto,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.OrderWhereInput = {
      buyerId,
      ...(query.status ? { status: query.status as PrismaOrderStatus } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { business: { select: { displayName: true } } },
        orderBy: { placedAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.order.count({ where }),
    ]);
    return {
      items: (items as OrderWithBusiness[]).map((order) => this.toSummaryDto(order)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  private async requireReadableOrder(orderId: string, ability: AppAbility): Promise<OrderWithRelations> {
    const order = await this.loadOrderWithRelations(orderId);
    if (!ability.can('read', subject('Order', order))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to view this order',
      });
    }
    return order;
  }

  async getOrder(orderId: string, ability: AppAbility): Promise<OrderDto> {
    return this.toOrderDto(await this.requireReadableOrder(orderId, ability));
  }

  // ───────────────────────────── Buyer actions ─────────────────────────────

  async cancelOrder(
    ability: AppAbility,
    orderId: string,
    dto: OrderCancelDto,
  ): Promise<OrderDto> {
    const order = await this.loadOrderWithRelations(orderId);
    if (!ability.can('update', subject('Order', order))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to cancel this order',
      });
    }
    const current = order.status as OrderStatus;
    if (TERMINAL_STATUSES.includes(current)) {
      throw new BadRequestException({
        code: 'INVALID_ORDER_TRANSITION',
        message: `Cannot cancel an order in ${current} status`,
      });
    }
    const target: OrderStatus = BUYER_DIRECT_CANCEL_FROM.includes(current)
      ? 'CANCELLED'
      : 'CANCELLATION_REQUESTED';
    return this.applyTransition({
      orderId,
      ability,
      action: 'update',
      actorId: order.buyerId,
      actorRole: 'CUSTOMER',
      to: target,
      note: dto.reason?.trim() || 'Cancellation requested by buyer',
      allowedTargets: BUYER_CANCEL_TARGETS,
    });
  }

  async confirmDelivery(ability: AppAbility, orderId: string): Promise<OrderDto> {
    const order = await this.loadOrderWithRelations(orderId);
    if (!ability.can('update', subject('Order', order))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to confirm this order',
      });
    }
    const current = order.status as OrderStatus;
    const target: OrderStatus | null =
      current === 'SHIPPED' ? 'DELIVERED' : current === 'DELIVERED' ? 'COMPLETED' : null;
    if (!target) {
      throw new BadRequestException({
        code: 'INVALID_ORDER_TRANSITION',
        message: `Order in ${current} status cannot be confirmed as delivered`,
      });
    }
    return this.applyTransition({
      orderId,
      ability,
      action: 'update',
      actorId: order.buyerId,
      actorRole: 'CUSTOMER',
      to: target,
      note: 'Delivery confirmed by buyer',
      allowedTargets: BUYER_CONFIRM_TARGETS,
    });
  }

  // ───────────────────────────── Seller fulfillment ─────────────────────────────

  async listSellerOrders(
    businessIds: string[],
    query: OrderListQueryDto,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    const scoped = Array.from(new Set(businessIds.filter(Boolean)));
    if (scoped.length === 0) {
      return { items: [], meta: buildPaginationMeta(query.page, query.limit, 0) };
    }
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.OrderWhereInput = {
      businessId: { in: scoped },
      ...(query.status ? { status: query.status as PrismaOrderStatus } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { business: { select: { displayName: true } } },
        orderBy: { placedAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.order.count({ where }),
    ]);
    return {
      items: (items as OrderWithBusiness[]).map((order) => this.toSummaryDto(order)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async transitionSellerOrder(
    ability: AppAbility,
    orderId: string,
    dto: OrderTransitionDto,
  ): Promise<OrderDto> {
    return this.applyTransition({
      orderId,
      ability,
      action: 'fulfill',
      actorId: null,
      actorRole: 'SELLER',
      to: dto.status as OrderStatus,
      note: dto.note?.trim() || null,
      allowedTargets: SELLER_TARGETS,
    });
  }

  // ───────────────────────────── Admin intervention ─────────────────────────────

  async listAdminOrders(
    query: OrderListQueryDto,
  ): Promise<PaginatedResponse<OrderSummaryDto>> {
    const skip = (query.page - 1) * query.limit;
    const where: Prisma.OrderWhereInput = query.status
      ? { status: query.status as PrismaOrderStatus }
      : {};
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: { business: { select: { displayName: true } } },
        orderBy: { placedAt: query.sortOrder },
        skip,
        take: query.limit,
      }),
      this.prisma.order.count({ where }),
    ]);
    return {
      items: (items as OrderWithBusiness[]).map((order) => this.toSummaryDto(order)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  async transitionAdminOrder(
    ability: AppAbility,
    actorId: string,
    actorRole: string,
    orderId: string,
    dto: OrderTransitionDto,
    audit: OrderAuditMeta,
  ): Promise<OrderDto> {
    return this.applyTransition({
      orderId,
      ability,
      action: 'manage',
      actorId,
      actorRole,
      to: dto.status as OrderStatus,
      note: dto.note?.trim() || null,
      audit,
      recordAudit: true,
    });
  }

  // ───────────────────────────── Transition engine ─────────────────────────────

  /**
   * Payment-driven lifecycle transition (Phase 15). Invoked by the payments
   * module only after a verified provider event or an authorized admin
   * reconciliation — never from an unverified client "success" callback.
   * The target is validated against ORDER_TRANSITIONS and appended to the
   * order event log so the audit trail stays complete.
   */
  async applyPaymentTransition(params: {
    orderId: string;
    to: OrderStatus;
    note: string;
    actorId?: string | null;
    actorRole?: string;
  }): Promise<{ orderNumber: string; from: OrderStatus; to: OrderStatus }> {
    const order = await this.prisma.order.findUnique({ where: { id: params.orderId } });
    if (!order) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order was not found' });
    }
    const from = order.status as OrderStatus;
    const permitted = ORDER_TRANSITIONS[from] ?? [];
    if (!permitted.includes(params.to)) {
      throw new BadRequestException({
        code: 'INVALID_ORDER_TRANSITION',
        message: `Order cannot transition from ${from} to ${params.to}`,
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: params.orderId },
        data: { status: params.to as PrismaOrderStatus },
      });
      await tx.orderEvent.create({
        data: {
          orderId: params.orderId,
          fromStatus: from as PrismaOrderStatus,
          toStatus: params.to as PrismaOrderStatus,
          actorId: params.actorId ?? null,
          actorRole: params.actorRole ?? 'SYSTEM',
          note: params.note,
        },
      });
    });
    return { orderNumber: order.orderNumber, from, to: params.to };
  }

  private async applyTransition(params: {
    orderId: string;
    ability: AppAbility;
    action: AppAction;
    actorId: string | null;
    actorRole: string;
    to: OrderStatus;
    note: string | null;
    allowedTargets?: readonly OrderStatus[];
    audit?: OrderAuditMeta;
    recordAudit?: boolean;
  }): Promise<OrderDto> {
    const { orderId, ability, action, actorId, actorRole, to, note } = params;
    const order = await this.loadOrderWithRelations(orderId);

    if (!ability.can(action, subject('Order', order))) {
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: 'You do not have permission to update this order',
      });
    }

    const from = order.status as OrderStatus;
    const permittedTargets = ORDER_TRANSITIONS[from] ?? [];
    const withinRole = params.allowedTargets ? params.allowedTargets.includes(to) : true;
    if (!permittedTargets.includes(to) || !withinRole) {
      throw new BadRequestException({
        code: 'INVALID_ORDER_TRANSITION',
        message: `Order cannot transition from ${from} to ${to}`,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id: orderId },
        data: { status: to as PrismaOrderStatus },
      });
      await tx.orderEvent.create({
        data: {
          orderId,
          fromStatus: from as PrismaOrderStatus,
          toStatus: to as PrismaOrderStatus,
          actorId,
          actorRole,
          note,
        },
      });
    });

    if (to === 'COMPLETED') {
      // Delivery confirmed: held escrow on this order becomes eligible for
      // settlement release (Phase 16). Best-effort — the escrow record is
      // authoritative and release remains admin-driven.
      await this.ledger.markEligibleForOrder(orderId).catch(() => undefined);
    }

    const updated = await this.loadOrderDto(orderId);

    if (params.recordAudit) {
      await this.platformService
        .recordAuditLog({
          actorId: actorId ?? undefined,
          actorRole,
          action: 'ORDER_STATUS_CHANGED',
          resource: 'orders',
          resourceId: orderId,
          beforeState: { status: from },
          afterState: { status: to, orderNumber: order.orderNumber },
          ipAddress: params.audit?.ipAddress,
          userAgent: params.audit?.userAgent,
          correlationId: params.audit?.correlationId,
        })
        .catch(() => undefined);
    }

    return updated;
  }
}
