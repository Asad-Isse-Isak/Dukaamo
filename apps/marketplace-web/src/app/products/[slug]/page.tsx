'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  Headset,
  Heart,
  Loader2,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import type { ProductDetailDto, ProductSummaryDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { EmptyState, Skeleton, SponsoredBadge, VerifiedBadge } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { ProductFallbackVisual } from '../../../components/category-visual';
import { StorefrontProductCard } from '../../../components/storefront-product-card';
import { useMarketplaceChrome } from '../../../components/marketplace-chrome';
import { cachedFetch } from '../../../lib/data-cache';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';

function formatMoney(amount: number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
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

export default function PublicProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = typeof params?.slug === 'string' ? params.slug : '';
  const { locale, refreshCartCount, showToast } = useMarketplaceChrome();

  const [loading, setLoading] = useState(true);
  const [product, setProduct] = useState<ProductDetailDto | null>(null);
  const [related, setRelated] = useState<ProductSummaryDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState<'cart' | 'wishlist' | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [heroFailed, setHeroFailed] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<'retail' | 'wholesale'>('retail');
  const [quantity, setQuantity] = useState(1);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const requireSignIn = useCallback(() => {
    router.replace(`/auth/login?next=${encodeURIComponent(`/products/${slug}`)}`);
  }, [router, slug]);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setHeroFailed(false);
    cachedFetch(
      `product:${slug}`,
      () => marketplaceApi.getCatalogProduct(slug),
      { ttlMs: 45_000, timeoutMs: 4_500 },
    )
      .then((res) => {
        if (!active) return;
        setProduct(res);
        setActiveImage(0);
        setErrorMessage(null);
        const defaultChannel = res.supportsRetail ? 'retail' : 'wholesale';
        setSelectedChannel(defaultChannel);
        setQuantity(defaultChannel === 'wholesale' ? Math.max(1, res.wholesaleMinQty ?? 1) : 1);

        if (res.category?.slug) {
          void cachedFetch(
            `related:${res.category.slug}`,
            () => marketplaceApi.listCatalogProducts({ category: res.category!.slug, limit: 5 }),
            { ttlMs: 60_000, timeoutMs: 4_500 },
          )
            .then((rel) => {
              if (!active) return;
              setRelated(rel.items.filter((item) => item.id !== res.id).slice(0, 4));
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!active) return;
        setProduct(null);
        setErrorMessage(extractErrorMessage(err, 'Product not found'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const handleChannelSwitch = (channel: 'retail' | 'wholesale') => {
    if (!product) return;
    setSelectedChannel(channel);
    if (channel === 'wholesale') {
      setQuantity((q) => Math.max(q, product.wholesaleMinQty ?? 1));
    } else {
      setQuantity(1);
    }
  };

  const addToCart = useCallback(async () => {
    if (!product) return;
    setActionPending('cart');
    setActionNotice(null);
    try {
      await marketplaceApi.addCartItem({
        productId: product.id,
        channel: selectedChannel,
        quantity,
      });
      void refreshCartCount();
      const msg = translate(locale, 'addedToCart');
      setActionNotice(msg);
      showToast(msg);
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        requireSignIn();
        return;
      }
      setActionNotice(extractErrorMessage(error, 'Could not add the item to your cart'));
    } finally {
      setActionPending(null);
    }
  }, [locale, product, quantity, refreshCartCount, requireSignIn, selectedChannel, showToast]);

  const addToWishlist = useCallback(async () => {
    if (!product) return;
    setActionPending('wishlist');
    setActionNotice(null);
    try {
      await marketplaceApi.addWishlistItem({ productId: product.id });
      const msg = translate(locale, 'savedToWishlist');
      setActionNotice(msg);
      showToast(msg);
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        requireSignIn();
        return;
      }
      setActionNotice(extractErrorMessage(error, 'Could not save the item to your wishlist'));
    } finally {
      setActionPending(null);
    }
  }, [locale, product, requireSignIn, showToast]);

  const gallery = (product?.images ?? []).filter((image) => Boolean(image.secureUrl));
  const activeIndex = Math.min(activeImage, Math.max(gallery.length - 1, 0));
  const heroImage = gallery[activeIndex]?.secureUrl ?? product?.primaryImageUrl ?? null;

  const activeUnitPrice =
    product && selectedChannel === 'wholesale'
      ? product.wholesalePrice ?? product.retailPrice
      : product?.retailPrice ?? product?.wholesalePrice;
  const minAllowedQty =
    product && selectedChannel === 'wholesale' ? Math.max(1, product.wholesaleMinQty ?? 1) : 1;
  const roundedStars = Math.round(product?.ratingAvg ?? 0);
  const savingsPct =
    product?.retailPrice &&
    product?.wholesalePrice &&
    product.wholesalePrice < product.retailPrice
      ? Math.round(((product.retailPrice - product.wholesalePrice) / product.retailPrice) * 100)
      : 0;

  return (
    <main style={{ background: '#FFFFFF', minHeight: '75vh' }}>
      <section
        className="dk-marketplace-container"
        style={{ paddingTop: 22, paddingBottom: 40, display: 'grid', gap: 28 }}
      >
        {loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: 28 }}>
            <Skeleton height={440} />
            <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
              <Skeleton height={28} width="65%" />
              <Skeleton height={44} width="45%" />
              <Skeleton height={110} />
              <Skeleton height={52} />
              <Skeleton height={96} />
            </div>
          </div>
        ) : !product ? (
          <div style={{ display: 'grid', gap: 14, justifyItems: 'center', padding: '40px 0' }}>
            <EmptyState title="Product unavailable" body={errorMessage ?? 'This product is not published.'} />
            <Link href="/products" className="dk-pill-btn dk-pill-btn-primary" style={{ padding: '11px 24px' }}>
              <ArrowLeft size={15} aria-hidden="true" />
              <span>{t('browseProducts')}</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Crisp Breadcrumbs */}
            <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: '#5D6F68', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <Link href="/" style={{ color: '#0E5A43', fontWeight: 600, textDecoration: 'none' }}>
                {t('home')}
              </Link>
              <ChevronRight size={13} aria-hidden="true" />
              <Link href="/products" style={{ color: '#0E5A43', fontWeight: 600, textDecoration: 'none' }}>
                {t('products')}
              </Link>
              {product.category ? (
                <>
                  <ChevronRight size={13} aria-hidden="true" />
                  <Link
                    href={`/products?category=${encodeURIComponent(product.category.slug)}`}
                    style={{ color: '#0E5A43', fontWeight: 600, textDecoration: 'none' }}
                  >
                    {locale === 'so' ? product.category.nameSo : product.category.nameEn}
                  </Link>
                </>
              ) : null}
              <ChevronRight size={13} aria-hidden="true" />
              <span style={{ fontWeight: 600, color: '#10201B' }}>{product.name}</span>
            </nav>

            {/* Primary 2-Column Responsive Product Stage */}
            <div className="dk-pdp-grid">
              {/* Left Gallery Column */}
              <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
                <div className="dk-pdp-stage">
                  {heroImage && !heroFailed ? (
                    <img
                      src={heroImage}
                      alt={product.name}
                      onError={() => setHeroFailed(true)}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    <ProductFallbackVisual categorySlug={product.category?.slug} />
                  )}
                  <div style={{ position: 'absolute', top: 14, left: 14, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {product.sponsored ? <SponsoredBadge locale={locale} /> : null}
                    {product.isFeatured ? (
                      <span style={{ padding: '5px 12px', borderRadius: 999, background: '#0E5A43', color: '#FFFFFF', fontSize: 11.5, fontWeight: 700 }}>
                        Featured
                      </span>
                    ) : null}
                    {savingsPct >= 5 ? (
                      <span style={{ padding: '5px 12px', borderRadius: 999, background: '#10B981', color: '#FFFFFF', fontSize: 11.5, fontWeight: 700 }}>
                        Save {savingsPct}% wholesale
                      </span>
                    ) : null}
                  </div>
                </div>

                {gallery.length > 1 ? (
                  <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
                    {gallery.map((image, index) => (
                      <button
                        key={image.id}
                        type="button"
                        onClick={() => {
                          setActiveImage(index);
                          setHeroFailed(false);
                        }}
                        aria-label={`${t('imagesLabel')} ${index + 1}`}
                        style={{
                          width: 74,
                          height: 74,
                          padding: 0,
                          borderRadius: 14,
                          overflow: 'hidden',
                          cursor: 'pointer',
                          flexShrink: 0,
                          background: '#F4F8F6',
                          border: index === activeIndex ? '2px solid #0E5A43' : '1px solid #DCE8E2',
                          boxShadow: index === activeIndex ? '0 4px 12px rgba(14, 90, 67, 0.16)' : 'none',
                        }}
                      >
                        <img
                          src={image.secureUrl ?? ''}
                          alt={image.altText ?? product.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Right Purchase & Info Column */}
              <div style={{ display: 'grid', gap: 18, alignContent: 'start' }}>
                <div style={{ display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    {product.category ? (
                      <span style={{ padding: '4px 12px', borderRadius: 999, background: '#F2F7F5', color: '#0E5A43', fontSize: 12, fontWeight: 700 }}>
                        {locale === 'so' ? product.category.nameSo : product.category.nameEn}
                      </span>
                    ) : null}
                    {product.brand ? (
                      <span style={{ padding: '4px 12px', borderRadius: 999, background: '#EFF6FF', color: '#1E40AF', fontSize: 12, fontWeight: 600 }}>
                        {product.brand.name}
                      </span>
                    ) : null}
                    {product.availableQty > 0 ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 11px', borderRadius: 999, background: '#ECFDF5', color: '#065F46', fontSize: 12, fontWeight: 700 }}>
                        <CheckCircle2 size={13} aria-hidden="true" />
                        {t('inStock')} ({product.availableQty})
                      </span>
                    ) : (
                      <span className="dk-badge">{t('outOfStock')}</span>
                    )}
                  </div>

                  <h1
                    style={{
                      margin: 0,
                      fontSize: 'clamp(26px, 3.2vw, 36px)',
                      fontWeight: 800,
                      lineHeight: 1.15,
                      letterSpacing: '-0.025em',
                      color: '#10201B',
                    }}
                  >
                    {product.name}
                  </h1>

                  {/* Rating & SKU Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          size={15}
                          fill={s <= roundedStars ? '#0E5A43' : 'transparent'}
                          color={s <= roundedStars ? '#0E5A43' : '#C9D5D0'}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 600, color: '#2C3E37' }}>
                      {(product.ratingAvg || 0).toFixed(1)} ({product.ratingCount} reviews)
                    </span>
                    {product.totalSold > 0 ? (
                      <span style={{ fontSize: 13, color: '#5D6F68' }}>· {product.totalSold} sold</span>
                    ) : null}
                    {product.sku ? (
                      <span style={{ fontSize: 12.5, color: '#647770' }}>· {t('skuLabel')}: {product.sku}</span>
                    ) : null}
                  </div>
                </div>

                {product.shortDescription ? (
                  <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: '#42564F' }}>
                    {product.shortDescription}
                  </p>
                ) : null}

                {/* Buy Box Card */}
                <div className="dk-pdp-buybox">
                  {/* Channel Selector (Retail vs Wholesale) */}
                  {product.supportsRetail && product.supportsWholesale ? (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: 4, borderRadius: 14, background: '#EDF3F0' }}>
                      {(['retail', 'wholesale'] as const).map((ch) => {
                        const active = selectedChannel === ch;
                        return (
                          <button
                            key={ch}
                            type="button"
                            onClick={() => handleChannelSwitch(ch)}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 11,
                              border: 0,
                              background: active ? '#FFFFFF' : 'transparent',
                              color: active ? '#0E5A43' : '#536760',
                              fontSize: 13.5,
                              fontWeight: 700,
                              cursor: 'pointer',
                              boxShadow: active ? '0 3px 10px rgba(13, 46, 37, 0.08)' : 'none',
                            }}
                          >
                            {ch === 'retail'
                              ? t('retail')
                              : `${t('wholesale')}${product.wholesaleMinQty ? ` (min ${product.wholesaleMinQty})` : ''}`}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Big Price Display */}
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: 'clamp(28px, 3vw, 34px)',
                        fontWeight: 800,
                        color: '#0E5A43',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {formatMoney(activeUnitPrice, product.currency)}
                    </span>
                    <span style={{ fontSize: 13, color: '#5D6F68', fontWeight: 600 }}>
                      per unit {selectedChannel === 'wholesale' ? '(wholesale)' : ''}
                    </span>
                  </div>

                  {/* Quantity + Total Row */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: 4, borderRadius: 999, border: '1px solid #DCE8E2', background: '#FFFFFF' }}>
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        disabled={quantity <= minAllowedQty}
                        onClick={() => setQuantity((q) => Math.max(minAllowedQty, q - 1))}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          border: 0,
                          background: '#F2F7F5',
                          color: '#0E5A43',
                          display: 'grid',
                          placeItems: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Minus size={15} />
                      </button>
                      <span style={{ minWidth: 36, textAlign: 'center', fontWeight: 800, fontSize: 15, color: '#10201B' }}>
                        {quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        disabled={quantity >= product.availableQty}
                        onClick={() => setQuantity((q) => Math.min(product.availableQty || q + 1, q + 1))}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: '50%',
                          border: 0,
                          background: '#F2F7F5',
                          color: '#0E5A43',
                          display: 'grid',
                          placeItems: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                    {activeUnitPrice ? (
                      <div style={{ fontSize: 13.5, color: '#42564F' }}>
                        Subtotal:{' '}
                        <strong style={{ color: '#0E5A43', fontSize: 16 }}>
                          {formatMoney(activeUnitPrice * quantity, product.currency)}
                        </strong>
                      </div>
                    ) : null}
                  </div>

                  {/* Primary Action Buttons */}
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="dk-pill-btn dk-pill-btn-primary"
                      style={{ flex: '1 1 200px', minHeight: 48, fontSize: 15 }}
                      disabled={actionPending !== null || product.availableQty <= 0}
                      onClick={() => void addToCart()}
                    >
                      {actionPending === 'cart' ? (
                        <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <ShoppingCart size={17} aria-hidden="true" />
                      )}
                      <span>{product.availableQty > 0 ? t('addToCart') : t('outOfStock')}</span>
                    </button>
                    <button
                      type="button"
                      className="dk-pill-btn dk-pill-btn-outline"
                      style={{ minHeight: 48, padding: '0 18px' }}
                      disabled={actionPending !== null}
                      onClick={() => void addToWishlist()}
                      aria-label={t('addToWishlist')}
                    >
                      <Heart size={17} aria-hidden="true" />
                    </button>
                  </div>

                  {actionNotice ? (
                    <div
                      role="status"
                      style={{
                        padding: '9px 14px',
                        borderRadius: 12,
                        background: '#EEF7F3',
                        color: '#0E5A43',
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      {actionNotice}
                    </div>
                  ) : null}

                  {/* Micro Trust Strip */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, paddingTop: 6, borderTop: '1px solid #E3EDE8' }}>
                    {[
                      { icon: <Truck size={15} />, text: 'Fast delivery' },
                      { icon: <ShieldCheck size={15} />, text: 'Escrow safe' },
                      { icon: <Headset size={15} />, text: '24/7 support' },
                    ].map((trust) => (
                      <div key={trust.text} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: '#42564F' }}>
                        <span style={{ color: '#0E5A43', display: 'grid', placeItems: 'center' }}>{trust.icon}</span>
                        <span>{trust.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Verified Seller Card */}
                {product.business ? (
                  <Link
                    href={`/shops/${product.business.slug}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                      padding: 16,
                      borderRadius: 18,
                      border: '1px solid #E3EDE8',
                      background: '#FFFFFF',
                      textDecoration: 'none',
                      color: 'inherit',
                      boxShadow: '0 4px 16px rgba(13, 46, 37, 0.04)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <span
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 14,
                          background: '#EFF6F3',
                          color: '#0E5A43',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Store size={21} aria-hidden="true" />
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 11.5, color: '#5D6F68', fontWeight: 600 }}>
                          {t('soldByLabel')}
                        </div>
                        <div style={{ fontSize: 15, fontWeight: 700, color: '#10201B', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span>{product.business.displayName}</span>
                          <BadgeCheck size={15} color="#0E5A43" aria-hidden="true" />
                        </div>
                        <div style={{ fontSize: 12, color: '#5D6F68', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <MapPin size={12} aria-hidden="true" />
                          {product.business.city}, {product.business.region}
                        </div>
                      </div>
                    </div>
                    <VerifiedBadge label={t('verifiedSeller')} />
                  </Link>
                ) : null}
              </div>
            </div>

            {/* Pricing Tiers Table (Wholesale) */}
            {product.pricingTiers.length > 0 ? (
              <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#10201B' }}>
                  Wholesale Volume Pricing
                </h2>
                <div className="dk-dash-table-wrap">
                  <table className="dk-table">
                    <thead>
                      <tr>
                        <th>Minimum Qty</th>
                        <th>Maximum Qty</th>
                        <th>Unit Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {product.pricingTiers.map((tier, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 700 }}>{tier.minQty} units</td>
                          <td>{tier.maxQty ? `${tier.maxQty} units` : 'No limit'}</td>
                          <td style={{ fontWeight: 800, color: '#0E5A43' }}>
                            {formatMoney(tier.unitPrice, product.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}

            {/* Description & Specs Section */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 20 }}>
              {product.description ? (
                <div className="dk-dash-card" style={{ display: 'grid', gap: 10 }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#10201B' }}>
                    {t('descriptionLabel')}
                  </h2>
                  <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.68, color: '#42564F', whiteSpace: 'pre-wrap' }}>
                    {product.description}
                  </p>
                </div>
              ) : null}

              {product.attributes.length > 0 ? (
                <div className="dk-dash-card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#10201B' }}>
                    {t('specificationsLabel')}
                  </h2>
                  <div style={{ display: 'grid', gap: 8 }}>
                    {product.attributes.map((attr) => (
                      <div
                        key={attr.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                          fontSize: 13.5,
                          padding: '8px 12px',
                          borderRadius: 10,
                          background: '#F6FAF8',
                        }}
                      >
                        <span style={{ color: '#5D6F68', fontWeight: 500 }}>{attr.name}</span>
                        <span style={{ color: '#10201B', fontWeight: 700, textAlign: 'right' }}>{attr.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Variants List */}
            {product.variants.length > 0 ? (
              <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#10201B' }}>
                  {t('variantsLabel')}
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))', gap: 12 }}>
                  {product.variants.map((variant) => (
                    <div
                      key={variant.id}
                      style={{
                        padding: 14,
                        borderRadius: 14,
                        border: '1px solid #E3EDE8',
                        background: '#F8FBFA',
                        display: 'grid',
                        gap: 6,
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 14, color: '#10201B' }}>
                        {variant.name}
                        {variant.isDefault ? ' · Default' : ''}
                      </div>
                      <div style={{ fontSize: 12, color: '#5D6F68' }}>
                        {t('skuLabel')}: {variant.sku}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                        <strong style={{ color: '#0E5A43' }}>
                          {formatMoney(variant.retailPrice ?? variant.wholesalePrice, product.currency)}
                        </strong>
                        {variant.availableQty > 0 ? (
                          <span className="dk-badge dk-badge-verified">{variant.availableQty} left</span>
                        ) : (
                          <span className="dk-badge">{t('outOfStock')}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Related Products Grid */}
            {related.length > 0 ? (
              <section style={{ display: 'grid', gap: 20, marginTop: 12 }}>
                <div>
                  <span className="dk-eyebrow">YOU MAY ALSO LIKE</span>
                  <h2 className="dk-section-title">Related products</h2>
                </div>
                <div className="dk-products-grid">
                  {related.map((item) => (
                    <StorefrontProductCard key={item.id} product={item} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        )}
      </section>
    </main>
  );
}
