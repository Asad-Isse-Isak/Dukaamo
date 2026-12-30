'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Heart, Loader2, ShoppingCart, Star } from 'lucide-react';
import type { ProductSummaryDto } from '@dukaamo/types';
import { SponsoredBadge } from '@dukaamo/ui';
import { ProductFallbackVisual } from './category-visual';
import { useMarketplaceChrome } from './marketplace-chrome';

function formatMoney(amount: number | null, currency = 'USD'): string {
  if (amount === null || Number.isNaN(amount)) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function StorefrontProductCard({
  product,
  compact = false,
}: {
  product: ProductSummaryDto;
  compact?: boolean;
}) {
  const { locale, t, wishlistProductIds, toggleWishlist, addProductToCart } = useMarketplaceChrome();
  const [imgFailed, setImgFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [wishing, setWishing] = useState(false);

  const isSaved = wishlistProductIds.has(product.id);
  const displayPrice = product.retailPrice ?? product.wholesalePrice;
  const compareAtPrice =
    product.retailPrice &&
    product.wholesalePrice &&
    product.wholesalePrice < product.retailPrice
      ? null
      : null;

  const wholesaleSavingsPct =
    product.retailPrice &&
    product.wholesalePrice &&
    product.wholesalePrice < product.retailPrice
      ? Math.round(((product.retailPrice - product.wholesalePrice) / product.retailPrice) * 100)
      : 0;

  const roundedStars = Math.round(product.ratingAvg || 0);
  const outOfStock = product.availableQty <= 0;

  async function handleAddToCart() {
    if (adding || outOfStock) return;
    setAdding(true);
    try {
      await addProductToCart(product);
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleWishlist() {
    if (wishing) return;
    setWishing(true);
    try {
      await toggleWishlist(product);
    } finally {
      setWishing(false);
    }
  }

  return (
    <article className="dk-store-product-card">
      <div className="dk-store-product-media">
        <Link
          href={`/products/${product.slug}`}
          aria-label={product.name}
          style={{ width: '100%', height: '100%', display: 'block', textDecoration: 'none' }}
        >
          {product.primaryImageUrl && !imgFailed ? (
            <img
              src={product.primaryImageUrl}
              alt={product.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <ProductFallbackVisual categorySlug={product.category?.slug} />
          )}
        </Link>

        {/* Top-Left Pill Badge */}
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            pointerEvents: 'none',
          }}
        >
          {product.sponsored ? (
            <SponsoredBadge locale={locale} />
          ) : wholesaleSavingsPct >= 5 ? (
            <span
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                background: '#0E5A43',
                color: '#FFFFFF',
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1.2,
              }}
            >
              -{wholesaleSavingsPct}% {t('wholesale')}
            </span>
          ) : product.isFeatured ? (
            <span
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                background: '#0E5A43',
                color: '#FFFFFF',
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1.2,
              }}
            >
              Featured
            </span>
          ) : product.supportsWholesale && !product.supportsRetail ? (
            <span
              style={{
                padding: '4px 10px',
                borderRadius: 999,
                background: '#D1FAE5',
                color: '#064E3B',
                fontSize: 11,
                fontWeight: 700,
                lineHeight: 1.2,
              }}
            >
              {t('wholesale')}
            </span>
          ) : null}
        </div>

        {/* Top-Right Wishlist Button */}
        <button
          type="button"
          className="dk-store-wish-btn"
          aria-label={isSaved ? t('removeFromWishlist') : t('addToWishlist')}
          aria-pressed={isSaved}
          onClick={() => void handleToggleWishlist()}
          disabled={wishing}
        >
          <Heart
            size={16}
            fill={isSaved ? '#0E5A43' : 'none'}
            color={isSaved ? '#0E5A43' : '#2D423A'}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Card Body */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: compact ? 6 : 8,
          padding: compact ? '12px 14px 14px' : '14px 16px 16px',
          flex: 1,
        }}
      >
        <Link
          href={`/products/${product.slug}`}
          style={{
            textDecoration: 'none',
            color: '#10201B',
            fontSize: 15,
            fontWeight: 700,
            lineHeight: 1.32,
            minHeight: 39,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
          }}
        >
          {product.name}
        </Link>

        {/* Star Rating Row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 1.5 }} aria-label={`Rated ${product.ratingAvg} out of 5`}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={13}
                fill={star <= roundedStars ? '#0E5A43' : 'transparent'}
                color={star <= roundedStars ? '#0E5A43' : '#C9D5D0'}
                aria-hidden="true"
              />
            ))}
          </div>
          <span style={{ fontSize: 11.5, color: '#647770', fontWeight: 500 }}>
            ({product.ratingCount})
          </span>
          {!product.ratingCount && product.category ? (
            <span style={{ fontSize: 11.5, color: '#647770', marginLeft: 'auto' }}>
              {locale === 'so' ? product.category.nameSo : product.category.nameEn}
            </span>
          ) : null}
        </div>

        {/* Price Row */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: 17.5,
              fontWeight: 800,
              color: '#0E5A43',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatMoney(displayPrice, product.currency)}
          </span>
          {compareAtPrice ? (
            <span
              style={{
                fontSize: 12.5,
                color: '#889993',
                textDecoration: 'line-through',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {formatMoney(compareAtPrice, product.currency)}
            </span>
          ) : product.supportsWholesale &&
            product.wholesalePrice &&
            product.retailPrice &&
            product.wholesalePrice < product.retailPrice ? (
            <span style={{ fontSize: 11.5, color: '#5D6F68', fontWeight: 500 }}>
              {t('wholesale')}: {formatMoney(product.wholesalePrice, product.currency)}
            </span>
          ) : null}
        </div>

        {/* Full-Width Emerald Pill CTA */}
        <button
          type="button"
          className="dk-pill-btn dk-pill-btn-primary"
          disabled={adding || outOfStock}
          onClick={() => void handleAddToCart()}
          style={{
            width: '100%',
            minHeight: 40,
            marginTop: 'auto',
            padding: '0 14px',
            fontSize: 13.5,
            background: outOfStock ? '#CBD5E1' : '#0E5A43',
            color: outOfStock ? '#475569' : '#FFFFFF',
            boxShadow: outOfStock ? 'none' : undefined,
          }}
        >
          {adding ? (
            <Loader2 size={15} className="animate-spin" aria-hidden="true" />
          ) : (
            <ShoppingCart size={15} aria-hidden="true" />
          )}
          <span>{outOfStock ? t('outOfStock') : t('addToCart')}</span>
        </button>
      </div>
    </article>
  );
}
