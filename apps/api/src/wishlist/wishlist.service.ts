import { Injectable, NotFoundException } from '@nestjs/common';
import type { WishlistDto, WishlistItemDto } from '@dukaamo/types';
import {
  ProductStatus,
  VerificationStatus,
  type Business,
  type Prisma,
  type Product,
  type ProductImage,
  type ProductVariant,
  type Wishlist,
  type WishlistItem,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AddWishlistItemDto } from './dto/wishlist.dto';

type WishlistProduct = Product & {
  images?: ProductImage[];
  variants?: ProductVariant[];
  business?: Business | null;
};

type WishlistItemWithProduct = WishlistItem & { product: WishlistProduct };
type WishlistWithItems = Wishlist & { items: WishlistItemWithProduct[] };

@Injectable()
export class WishlistService {
  constructor(private readonly prisma: PrismaService) {}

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

  private primaryImageKey(product: WishlistProduct): string | null {
    const images = product.images ?? [];
    if (images.length === 0) return null;
    const primary = images.find((image) => image.isPrimary);
    return (primary ?? images[0]).assetKey;
  }

  private decimalToNumber(value: Prisma.Decimal | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    return Number(value);
  }

  private isInStock(product: WishlistProduct, variantId: string | null): boolean {
    if (variantId) {
      const variant = (product.variants ?? []).find((item) => item.id === variantId);
      if (!variant || !variant.isActive) return false;
      return variant.stockQty - variant.reservedQty > 0;
    }
    return product.stockQty - product.reservedQty > 0;
  }

  private buildItem(item: WishlistItemWithProduct): WishlistItemDto {
    const product = item.product;
    const listed = product.status === ProductStatus.PUBLISHED && this.isBusinessPublic(product.business);
    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productSlug: product.slug,
      name: product.name,
      imageAssetKey: this.primaryImageKey(product),
      businessId: product.businessId,
      businessName: product.business?.displayName ?? '',
      retailPrice: listed ? this.decimalToNumber(product.retailPrice) : null,
      wholesalePrice: listed ? this.decimalToNumber(product.wholesalePrice) : null,
      currency: product.currency,
      inStock: listed && this.isInStock(product, item.variantId),
      addedAt: item.createdAt.toISOString(),
    };
  }

  private toWishlistDto(wishlist: WishlistWithItems | null): WishlistDto {
    if (!wishlist || wishlist.items.length === 0) {
      return {
        id: wishlist?.id ?? null,
        itemCount: 0,
        items: [],
        updatedAt: wishlist ? wishlist.updatedAt.toISOString() : null,
      };
    }
    return {
      id: wishlist.id,
      itemCount: wishlist.items.length,
      items: wishlist.items.map((item) => this.buildItem(item)),
      updatedAt: wishlist.updatedAt.toISOString(),
    };
  }

  private async loadWishlist(userId: string): Promise<WishlistWithItems | null> {
    return (await this.prisma.wishlist.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: 'desc' },
          include: { product: { include: this.productInclude() } },
        },
      },
    })) as WishlistWithItems | null;
  }

  async getWishlist(userId: string): Promise<WishlistDto> {
    return this.toWishlistDto(await this.loadWishlist(userId));
  }

  async addItem(userId: string, dto: AddWishlistItemDto): Promise<WishlistDto> {
    const product = (await this.prisma.product.findUnique({
      where: { id: dto.productId },
      include: this.productInclude(),
    })) as WishlistProduct | null;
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

    const variantId = dto.variantId ?? null;
    const wishlist = await this.prisma.wishlist.findUnique({ where: { userId } });
    const target = wishlist ?? (await this.prisma.wishlist.create({ data: { userId } }));

    const existing = await this.prisma.wishlistItem.findFirst({
      where: { wishlistId: target.id, productId: product.id, variantId },
    });
    if (!existing) {
      await this.prisma.wishlistItem.create({
        data: { wishlistId: target.id, productId: product.id, variantId },
      });
      await this.prisma.wishlist.update({ where: { id: target.id }, data: { updatedAt: new Date() } });
    }
    return this.getWishlist(userId);
  }

  private async loadOwnedItem(userId: string, itemId: string): Promise<WishlistItem> {
    const item = await this.prisma.wishlistItem.findFirst({
      where: { id: itemId, wishlist: { userId } },
    });
    if (!item) {
      throw new NotFoundException({
        code: 'WISHLIST_ITEM_NOT_FOUND',
        message: 'Wishlist item was not found',
      });
    }
    return item;
  }

  async removeItem(userId: string, itemId: string): Promise<WishlistDto> {
    const item = await this.loadOwnedItem(userId, itemId);
    await this.prisma.wishlistItem.delete({ where: { id: item.id } });
    await this.prisma.wishlist.update({ where: { id: item.wishlistId }, data: { updatedAt: new Date() } });
    return this.getWishlist(userId);
  }
}
