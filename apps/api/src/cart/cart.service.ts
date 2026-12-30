import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CartDto,
  CartItemDto,
  CartItemIssue,
  CartSellerGroupDto,
  ProductChannel,
} from '@dukaamo/types';
import {
  CartItemChannel,
  ProductStatus,
  VerificationStatus,
  type Business,
  type Cart,
  type CartItem,
  type Prisma,
  type Product,
  type ProductImage,
  type ProductVariant,
} from '@prisma/client';
import { PricingEngine } from '../catalog/pricing.engine';
import { PrismaService } from '../prisma/prisma.service';
import type { AddCartItemDto, UpdateCartItemDto } from './dto/cart.dto';

type CartProduct = Product & {
  images?: ProductImage[];
  variants?: ProductVariant[];
  business?: Business | null;
};

type CartItemWithProduct = CartItem & { product: CartProduct };
type CartWithItems = Cart & { items: CartItemWithProduct[] };

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricingEngine: PricingEngine,
  ) {}

  private toDbChannel(channel: ProductChannel): CartItemChannel {
    return channel === 'wholesale' ? CartItemChannel.WHOLESALE : CartItemChannel.RETAIL;
  }

  private fromDbChannel(channel: CartItemChannel): ProductChannel {
    return channel === CartItemChannel.WHOLESALE ? 'wholesale' : 'retail';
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

  private primaryImageKey(product: CartProduct): string | null {
    const images = product.images ?? [];
    if (images.length === 0) return null;
    const primary = images.find((image) => image.isPrimary);
    return (primary ?? images[0]).assetKey;
  }

  private async loadOrCreateCart(userId: string): Promise<Cart> {
    const existing = await this.prisma.cart.findUnique({ where: { userId } });
    if (existing) return existing;
    return this.prisma.cart.create({ data: { userId } });
  }

  private async loadCartWithItems(userId: string): Promise<CartWithItems | null> {
    return (await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
          include: { product: { include: this.productInclude() } },
        },
      },
    })) as CartWithItems | null;
  }

  private issueFromCode(code: string | undefined): CartItemIssue {
    switch (code) {
      case 'CHANNEL_NOT_SUPPORTED':
        return 'CHANNEL_NOT_SUPPORTED';
      case 'MOQ_NOT_MET':
        return 'MOQ_NOT_MET';
      case 'PRICE_NOT_AVAILABLE':
        return 'PRICE_NOT_AVAILABLE';
      default:
        return 'PRODUCT_UNAVAILABLE';
    }
  }

  /** Server-authoritative cart line: unit price, subtotal and availability are recomputed here. */
  private buildItem(item: CartItemWithProduct): CartItemDto {
    const product = item.product;
    const channel = this.fromDbChannel(item.channel);
    const base = {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productSlug: product.slug,
      name: product.name,
      imageAssetKey: this.primaryImageKey(product),
      businessId: product.businessId,
      businessName: product.business?.displayName ?? '',
      channel,
      quantity: item.quantity,
      currency: product.currency,
    };

    if (product.status !== ProductStatus.PUBLISHED || !this.isBusinessPublic(product.business)) {
      return {
        ...base,
        unitPrice: 0,
        listUnitPrice: 0,
        subtotal: 0,
        bulkDiscountPercent: 0,
        minOrderQty: 1,
        availableQty: 0,
        inStock: false,
        issue: 'PRODUCT_UNAVAILABLE',
      };
    }

    try {
      const quote = this.pricingEngine.buildQuote(product, channel, item.quantity, item.variantId);
      return {
        ...base,
        unitPrice: quote.unitPrice,
        listUnitPrice: quote.listUnitPrice,
        subtotal: quote.subtotal,
        bulkDiscountPercent: quote.bulkDiscountPercent,
        minOrderQty: quote.minOrderQty,
        availableQty: quote.availableQty,
        inStock: quote.inStock,
        issue: quote.inStock ? null : 'INSUFFICIENT_STOCK',
      };
    } catch (error) {
      const code =
        error instanceof BadRequestException
          ? (error.getResponse() as { code?: string })?.code
          : undefined;
      return {
        ...base,
        unitPrice: 0,
        listUnitPrice: 0,
        subtotal: 0,
        bulkDiscountPercent: 0,
        minOrderQty: 1,
        availableQty: 0,
        inStock: false,
        issue: this.issueFromCode(code),
      };
    }
  }

  private toCartDto(cart: CartWithItems | null): CartDto {
    if (!cart || cart.items.length === 0) {
      return {
        id: cart?.id ?? null,
        currency: cart?.currency ?? 'USD',
        distinctItemCount: 0,
        totalItemCount: 0,
        subtotal: 0,
        hasIssues: false,
        groups: [],
        updatedAt: cart ? cart.updatedAt.toISOString() : null,
      };
    }

    const groupsMap = new Map<string, CartSellerGroupDto>();
    let subtotal = 0;
    let totalItemCount = 0;
    let hasIssues = false;

    for (const rawItem of cart.items) {
      const item = this.buildItem(rawItem);
      const countsTowardTotal = !item.issue || item.issue === 'INSUFFICIENT_STOCK';
      if (countsTowardTotal) {
        subtotal = this.pricingEngine.round2(subtotal + item.subtotal);
      }
      totalItemCount += item.quantity;
      if (item.issue) hasIssues = true;

      const group = groupsMap.get(item.businessId) ?? {
        businessId: item.businessId,
        businessName: item.businessName,
        items: [],
        subtotal: 0,
        itemCount: 0,
        hasIssues: false,
      };
      group.items.push(item);
      group.itemCount += item.quantity;
      if (countsTowardTotal) {
        group.subtotal = this.pricingEngine.round2(group.subtotal + item.subtotal);
      }
      if (item.issue) group.hasIssues = true;
      groupsMap.set(item.businessId, group);
    }

    return {
      id: cart.id,
      currency: cart.currency,
      distinctItemCount: cart.items.length,
      totalItemCount,
      subtotal,
      hasIssues,
      groups: Array.from(groupsMap.values()),
      updatedAt: cart.updatedAt.toISOString(),
    };
  }

  async getCart(userId: string): Promise<CartDto> {
    return this.toCartDto(await this.loadCartWithItems(userId));
  }

  private async assertPurchasableProduct(productId: string): Promise<CartProduct> {
    const product = (await this.prisma.product.findUnique({
      where: { id: productId },
      include: this.productInclude(),
    })) as CartProduct | null;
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
    return product;
  }

  private async touchCart(cartId: string): Promise<void> {
    await this.prisma.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } });
  }

  async addItem(userId: string, dto: AddCartItemDto): Promise<CartDto> {
    const product = await this.assertPurchasableProduct(dto.productId);
    const channel: ProductChannel = dto.channel ?? (product.supportsRetail ? 'retail' : 'wholesale');
    const quantity = dto.quantity ?? 1;
    const variantId = dto.variantId ?? null;

    const cart = await this.loadOrCreateCart(userId);
    const existing = await this.prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: product.id,
        variantId,
        channel: this.toDbChannel(channel),
      },
    });

    const nextQuantity = existing ? existing.quantity + quantity : quantity;
    // Server-side gate: an invalid MOQ/price/stock combination is never persisted.
    this.pricingEngine.buildQuote(product, channel, nextQuantity, variantId);

    if (existing) {
      await this.prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: nextQuantity },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          variantId,
          channel: this.toDbChannel(channel),
          quantity,
        },
      });
    }
    await this.touchCart(cart.id);
    return this.getCart(userId);
  }

  private async loadOwnedItem(userId: string, itemId: string): Promise<CartItem> {
    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cart: { userId } },
    });
    if (!item) {
      throw new NotFoundException({
        code: 'CART_ITEM_NOT_FOUND',
        message: 'Cart item was not found',
      });
    }
    return item;
  }

  async updateItem(userId: string, itemId: string, dto: UpdateCartItemDto): Promise<CartDto> {
    const item = await this.loadOwnedItem(userId, itemId);
    const product = await this.assertPurchasableProduct(item.productId);
    this.pricingEngine.buildQuote(product, this.fromDbChannel(item.channel), dto.quantity, item.variantId);
    await this.prisma.cartItem.update({ where: { id: item.id }, data: { quantity: dto.quantity } });
    await this.touchCart(item.cartId);
    return this.getCart(userId);
  }

  async removeItem(userId: string, itemId: string): Promise<CartDto> {
    const item = await this.loadOwnedItem(userId, itemId);
    await this.prisma.cartItem.delete({ where: { id: item.id } });
    await this.touchCart(item.cartId);
    return this.getCart(userId);
  }

  async clearCart(userId: string): Promise<CartDto> {
    const cart = await this.prisma.cart.findUnique({ where: { userId } });
    if (cart) {
      await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
      await this.touchCart(cart.id);
    }
    return this.getCart(userId);
  }
}
