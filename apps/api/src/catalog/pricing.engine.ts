import { BadRequestException, Injectable } from '@nestjs/common';
import type { ProductPricingTierDto, ProductQuoteDto } from '@dukaamo/types';
import type { Business, Prisma, Product, ProductVariant } from '@prisma/client';
import { CatalogService } from './catalog.service';

export type PricedProduct = Product & {
  variants?: ProductVariant[];
  business?: Business | null;
};

/**
 * Server-authoritative line pricing engine.
 *
 * Single source of truth for unit price, minimum order quantity, bulk tier
 * discounts and availability. Clients never supply a price or derived total —
 * every value is recomputed from trusted DB records. Shared by the wholesale
 * quote flow (Phase 11) and the cart flow (Phase 13).
 */
@Injectable()
export class PricingEngine {
  constructor(private readonly catalogService: CatalogService) {}

  round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  decimalToNumber(value: Prisma.Decimal | number | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    return Number(value);
  }

  resolveTier(
    tiers: ProductPricingTierDto[],
    quantity: number,
  ): ProductPricingTierDto | null {
    let matched: ProductPricingTierDto | null = null;
    for (const tier of tiers) {
      const withinMin = quantity >= tier.minQty;
      const withinMax = tier.maxQty === null || tier.maxQty === undefined || quantity <= tier.maxQty;
      if (withinMin && withinMax && (!matched || tier.minQty > matched.minQty)) {
        matched = tier;
      }
    }
    return matched;
  }

  buildQuote(
    product: PricedProduct,
    channel: 'retail' | 'wholesale',
    quantity: number,
    variantId?: string | null,
  ): ProductQuoteDto {
    if (channel === 'retail' && !product.supportsRetail) {
      throw new BadRequestException({
        code: 'CHANNEL_NOT_SUPPORTED',
        message: 'This product does not support retail purchases',
      });
    }
    if (channel === 'wholesale' && !product.supportsWholesale) {
      throw new BadRequestException({
        code: 'CHANNEL_NOT_SUPPORTED',
        message: 'This product does not support wholesale purchases',
      });
    }

    let variant: ProductVariant | null = null;
    if (variantId) {
      variant = (product.variants ?? []).find((item) => item.id === variantId) ?? null;
      if (!variant || !variant.isActive) {
        throw new BadRequestException({
          code: 'VARIANT_NOT_AVAILABLE',
          message: 'The selected variant is not available for purchase',
        });
      }
    }

    const minOrderQty = channel === 'wholesale' ? Math.max(1, product.wholesaleMinQty ?? 1) : 1;
    if (!Number.isInteger(quantity) || quantity < minOrderQty) {
      throw new BadRequestException({
        code: 'MOQ_NOT_MET',
        message: `Minimum order quantity for this ${channel} offer is ${minOrderQty}`,
        details: { minOrderQty, requestedQuantity: quantity },
      });
    }

    const variantPrice = variant
      ? this.decimalToNumber(
          channel === 'wholesale' ? variant.wholesalePrice : variant.retailPrice,
        )
      : null;
    const productPrice = this.decimalToNumber(
      channel === 'wholesale' ? product.wholesalePrice : product.retailPrice,
    );
    const listUnitPrice = variantPrice ?? productPrice;
    if (listUnitPrice === null) {
      throw new BadRequestException({
        code: 'PRICE_NOT_AVAILABLE',
        message: `No ${channel} price is configured for this product`,
      });
    }

    const tierTable =
      channel === 'wholesale' ? this.catalogService.parsePricingTiers(product.pricingTiers) : [];
    const appliedTier = channel === 'wholesale' ? this.resolveTier(tierTable, quantity) : null;
    const unitPrice = this.round2(appliedTier ? appliedTier.unitPrice : listUnitPrice);
    const bulkDiscountPercent =
      listUnitPrice > 0
        ? this.round2(Math.max(0, ((listUnitPrice - unitPrice) / listUnitPrice) * 100))
        : 0;

    const availableQty = Math.max(
      0,
      variant ? variant.stockQty - variant.reservedQty : product.stockQty - product.reservedQty,
    );

    return {
      channel,
      quantity,
      unitPrice,
      subtotal: this.round2(unitPrice * quantity),
      currency: product.currency,
      listUnitPrice: this.round2(listUnitPrice),
      bulkDiscountPercent,
      minOrderQty,
      availableQty,
      inStock: availableQty >= quantity,
      appliedTier,
      tierTable,
    };
  }
}
