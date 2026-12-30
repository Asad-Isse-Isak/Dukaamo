'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headset,
  MapPin,
  ShieldCheck,
  Store,
  Truck,
  UtensilsCrossed,
  BadgeCheck,
} from 'lucide-react';
import type {
  CategoryDto,
  ProductSummaryDto,
  RestaurantProfileDto,
  ShopProfileDto,
} from '@dukaamo/types';
import { EmptyState, Skeleton } from '@dukaamo/ui';
import { HomeHeroCarousel } from '../components/home-hero-carousel';
import { CategoryVisual } from '../components/category-visual';
import { StorefrontProductCard } from '../components/storefront-product-card';
import { useMarketplaceChrome } from '../components/marketplace-chrome';
import { cachedFetch } from '../lib/data-cache';
import { extractErrorMessage, marketplaceApi } from '../lib/auth-client';

function ShopShowcaseCard({ shop }: { shop: ShopProfileDto }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <Link
      href={`/shops/${shop.slug}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 18,
        borderRadius: 18,
        background: '#FFFFFF',
        border: '1px solid #E5ECE8',
        textDecoration: 'none',
        color: 'inherit',
        transition: 'transform 160ms ease, box-shadow 160ms ease, border-color 160ms ease',
      }}
      className="dk-store-product-card"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div
          style={{
            width: 50,
            height: 50,
            borderRadius: 14,
            background: '#F2F7F5',
            border: '1px solid #E1ECE7',
            display: 'grid',
            placeItems: 'center',
            overflow: 'hidden',
            color: '#0E5A43',
            flexShrink: 0,
          }}
        >
          {shop.logoUrl && !logoFailed ? (
            <img
              src={shop.logoUrl}
              alt={shop.displayName}
              onError={() => setLogoFailed(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Store size={22} aria-hidden="true" />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: 15,
              fontWeight: 700,
              color: '#10201B',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {shop.displayName}
            </span>
            <BadgeCheck size={15} color="#0E5A43" aria-hidden="true" style={{ flexShrink: 0 }} />
          </div>
          <div style={{ fontSize: 12.5, color: '#5D6F68', marginTop: 2 }}>
            {shop.supportsWholesale && shop.supportsRetail
              ? 'Retail & Wholesale'
              : shop.supportsWholesale
                ? 'Wholesale'
                : 'Retail'}
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12.5, color: '#5D6F68', marginTop: 'auto' }}>
        <MapPin size={13} aria-hidden="true" />
        <span>
          {shop.city}, {shop.region}
        </span>
      </div>
    </Link>
  );
}

function RestaurantShowcaseCard({ restaurant }: { restaurant: RestaurantProfileDto }) {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <Link
      href={`/restaurants/${restaurant.slug}`}
      className="dk-store-product-card dk-restaurant-card"
    >
      <div
        style={{
          width: '100%',
          aspectRatio: '5 / 4',
          borderRadius: 14,
          background: '#F2F7F5',
          border: '1px solid #E1ECE7',
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
          color: '#0E5A43',
          flexShrink: 0,
        }}
      >
        {(restaurant.bannerUrl || restaurant.logoUrl) && !imgFailed ? (
          <img
            src={restaurant.bannerUrl ?? restaurant.logoUrl ?? ''}
            alt={restaurant.displayName}
            onError={() => setImgFailed(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <UtensilsCrossed size={26} aria-hidden="true" />
        )}
      </div>
      <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
        <div style={{ fontSize: 15.5, fontWeight: 700, color: '#10201B', display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {restaurant.displayName}
          </span>
          <BadgeCheck size={15} color="#0E5A43" aria-hidden="true" style={{ flexShrink: 0 }} />
        </div>
        <div style={{ fontSize: 13, color: '#5D6F68' }}>{restaurant.cuisineType}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12, color: '#5D6F68', marginTop: 2 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <MapPin size={12} aria-hidden="true" />
            {restaurant.city}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Clock size={12} aria-hidden="true" />
            {restaurant.prepTimeMinutes} min
          </span>
        </div>
      </div>
    </Link>
  );
}

export default function MarketplaceHomePage() {
  const { locale, t, categories: chromeCategories } = useMarketplaceChrome();

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [bestSellers, setBestSellers] = useState<ProductSummaryDto[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<ProductSummaryDto[]>([]);
  const [shops, setShops] = useState<ShopProfileDto[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantProfileDto[]>([]);

  const [loadingCategories, setLoadingCategories] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const sliderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chromeCategories.length > 0 && categories.length === 0) {
      setCategories(chromeCategories);
      setLoadingCategories(false);
    }
  }, [chromeCategories, categories.length]);

  useEffect(() => {
    let active = true;
    setLoadingCategories(true);
    setLoadingProducts(true);
    setApiError(null);

    void Promise.allSettled([
      cachedFetch('home:categories', () => marketplaceApi.listCatalogCategories({ limit: 50 }), { ttlMs: 120_000 }),
      cachedFetch('home:popular', () => marketplaceApi.listCatalogProducts({ limit: 12, sortBy: 'popular' }), { ttlMs: 60_000 }),
      cachedFetch('home:featured', () => marketplaceApi.listCatalogProducts({ limit: 8, featured: true, sortBy: 'rating' }), { ttlMs: 60_000 }),
      cachedFetch('home:shops', () => marketplaceApi.listPublicShops({ limit: 4 }), { ttlMs: 60_000 }),
      cachedFetch('home:restaurants', () => marketplaceApi.listPublicRestaurants({ limit: 2 }), { ttlMs: 60_000 }),
    ]).then(([catRes, popRes, featRes, shopRes, restRes]) => {
      if (!active) return;

      if (catRes.status === 'fulfilled') {
        setCategories(catRes.value.items);
      } else {
        setApiError(extractErrorMessage(catRes.reason, 'Could not load catalog from backend'));
      }
      setLoadingCategories(false);

      if (popRes.status === 'fulfilled') {
        setBestSellers(popRes.value.items);
      } else {
        setApiError((prev) => prev ?? extractErrorMessage(popRes.reason, 'Could not load products from backend'));
      }

      if (featRes.status === 'fulfilled' && featRes.value.items.length > 0) {
        setFeaturedProducts(featRes.value.items.slice(0, 4));
      } else if (popRes.status === 'fulfilled') {
        setFeaturedProducts(popRes.value.items.slice(4, 8));
      }
      setLoadingProducts(false);

      if (shopRes.status === 'fulfilled') setShops(shopRes.value.items);
      if (restRes.status === 'fulfilled') setRestaurants(restRes.value.items);
    });

    return () => {
      active = false;
    };
  }, []);

  const topCategories = useMemo(
    () => categories.filter((c) => !c.parentId).slice(0, 6),
    [categories],
  );

  const visibleBestSellers = bestSellers.slice(0, 10);

  function scrollSlider(direction: 'prev' | 'next') {
    const el = sliderRef.current;
    if (!el) return;
    const distance = Math.max(el.clientWidth * 0.78, 280);
    el.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  }

  return (
    <main style={{ background: '#FFFFFF' }}>
      <div
        className="dk-marketplace-container"
        style={{
          paddingTop: 22,
          paddingBottom: 12,
          display: 'grid',
          gap: 'clamp(40px, 5vw, 60px)',
        }}
      >
        {/* 1. Hero Carousel Banner */}
        <section aria-label="DUKAAMO — Suuqaaga, Doorashadaada.">
          <HomeHeroCarousel />
        </section>

        {/* Subtle error banner only if backend is actually unreachable */}
        {apiError ? (
          <div
            role="alert"
            style={{
              padding: '14px 18px',
              borderRadius: 14,
              border: '1px solid #FECACA',
              background: '#FEF2F2',
              color: '#B91C1C',
              fontSize: 13.5,
              fontWeight: 600,
            }}
          >
            {apiError}
          </div>
        ) : null}

        {/* 2. Browse by Category */}
        <section style={{ display: 'grid', gap: 22 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <span className="dk-eyebrow">
                {locale === 'so' ? 'QAYBAHEENA' : 'OUR CATEGORIES'}
              </span>
              <h2 className="dk-section-title">
                {locale === 'so' ? 'U baadh qayb ahaan' : 'Browse by category'}
              </h2>
            </div>
            <Link
              href="/categories"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: '#0E5A43',
                fontSize: 13.5,
                fontWeight: 700,
                textDecoration: 'none',
                paddingBottom: 4,
              }}
            >
              <span>{locale === 'so' ? 'Eeg dhammaan qaybaha' : 'View all categories'}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {loadingCategories ? (
            <div className="dk-cats-grid">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <div key={idx} style={{ display: 'grid', gap: 10 }}>
                  <Skeleton height={138} />
                  <Skeleton height={18} />
                </div>
              ))}
            </div>
          ) : topCategories.length === 0 ? (
            <EmptyState
              title="No categories available"
              body="Active categories from the backend catalog will appear here."
            />
          ) : (
            <div className="dk-cats-grid">
              {topCategories.map((category) => (
                <Link
                  key={category.id}
                  href={`/products?category=${encodeURIComponent(category.slug)}`}
                  className="dk-store-cat-tile"
                >
                  <div className="dk-store-cat-box">
                    <CategoryVisual category={category} />
                  </div>
                  <span className="dk-store-cat-label">
                    {locale === 'so' ? category.nameSo : category.nameEn}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* 3. Best Sellers Carousel (Live Backend Products) */}
        <section style={{ display: 'grid', gap: 22 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <span className="dk-eyebrow">
                {locale === 'so' ? 'ALAABTA CAANKA AH' : 'FEATURED PRODUCTS'}
              </span>
              <h2 className="dk-section-title">
                {locale === 'so' ? 'Kuwa ugu iibka badan' : 'Best sellers'}
              </h2>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Link
                href="/products?sortBy=popular"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: '#0E5A43',
                  fontSize: 13.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                  marginRight: 6,
                }}
              >
                <span>{t('viewAll')}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <button
                type="button"
                className="dk-circle-arrow"
                aria-label="Scroll best sellers left"
                onClick={() => scrollSlider('prev')}
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="dk-circle-arrow"
                aria-label="Scroll best sellers right"
                onClick={() => scrollSlider('next')}
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </div>

          {loadingProducts ? (
            <div className="dk-products-grid">
              {[1, 2, 3, 4].map((idx) => (
                <Skeleton key={idx} height={360} />
              ))}
            </div>
          ) : visibleBestSellers.length === 0 ? (
            <EmptyState
              title="No products published yet"
              body="Published marketplace products from verified sellers will appear here automatically."
            />
          ) : (
            <div ref={sliderRef} className="dk-hscroll" style={{ scrollPadding: 4 }}>
              {visibleBestSellers.map((product) => (
                <div key={product.id} className="dk-bestseller-slide">
                  <StorefrontProductCard product={product} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Mid-Page Special Offer / Wholesale Promo Banner */}
        <section>
          <div
            style={{
              position: 'relative',
              borderRadius: 24,
              overflow: 'hidden',
              background: '#EDF4F1',
              border: '1px solid #E2ECE7',
              minHeight: 'clamp(240px, 26vw, 310px)',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <img
              src="/images/promo-deals.jpg"
              alt="Curated marketplace deals and electronics"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: 'center right',
                display: 'block',
              }}
            />
            <div aria-hidden="true" className="dk-promo-scrim" />
            <div
              style={{
                position: 'relative',
                zIndex: 2,
                padding: 'clamp(26px, 4vw, 48px)',
                maxWidth: 500,
                display: 'grid',
                gap: 14,
              }}
            >
              <span
                style={{
                  width: 'fit-content',
                  padding: '5px 12px',
                  borderRadius: 999,
                  background: 'rgba(14, 90, 67, 0.1)',
                  color: '#0E5A43',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {locale === 'so' ? 'Qiimo-dhimis gaar ah' : 'Special offer'}
              </span>
              <h2
                style={{
                  margin: 0,
                  fontSize: 'clamp(24px, 3vw, 34px)',
                  fontWeight: 800,
                  lineHeight: 1.14,
                  letterSpacing: '-0.025em',
                  color: '#10201B',
                }}
              >
                {locale === 'so'
                  ? 'Kaydso marka aad jumlo u iibsato'
                  : 'Up to 20% off wholesale & curated picks'}
              </h2>
              <p
                style={{
                  margin: 0,
                  fontSize: 14.5,
                  lineHeight: 1.55,
                  color: '#42564F',
                  maxWidth: 400,
                }}
              >
                {locale === 'so'
                  ? 'Ka hel alaab tayo sare leh iibiyeyaal la xaqiijiyay oo leh qiimeyn daah-furan.'
                  : 'Equip your home or business with verified sellers and transparent tiered pricing across Somalia.'}
              </p>
              <div style={{ marginTop: 4 }}>
                <Link
                  href="/wholesale"
                  className="dk-pill-btn dk-pill-btn-outline"
                  style={{ padding: '11px 22px', fontSize: 13.5 }}
                >
                  <span>{locale === 'so' ? 'Eeg dalabyada' : 'View offer'}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Featured Grid (Live Backend Featured / Top Rated Products) */}
        {featuredProducts.length > 0 ? (
          <section style={{ display: 'grid', gap: 22 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <span className="dk-eyebrow">
                  {locale === 'so' ? 'DOORASHADA UGU FIICAN' : 'TOP PICKS'}
                </span>
                <h2 className="dk-section-title">
                  {locale === 'so' ? 'Alaabta lagu soo bandhigay' : 'Featured on Dukaamo'}
                </h2>
              </div>
              <Link
                href="/products"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#0E5A43',
                  fontSize: 13.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                  paddingBottom: 4,
                }}
              >
                <span>{t('browseProducts')}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className="dk-products-grid">
              {featuredProducts.map((product) => (
                <StorefrontProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        ) : null}

        {/* 6. Verified Shops & Restaurants (Live Backend Businesses) */}
        {shops.length > 0 || restaurants.length > 0 ? (
          <section style={{ display: 'grid', gap: 22 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <span className="dk-eyebrow">
                  {locale === 'so' ? 'SHABAKAD LA XAQIIJIYAY' : 'VERIFIED PARTNERS'}
                </span>
                <h2 className="dk-section-title">
                  {locale === 'so' ? 'Dukaamooyinka & Maqaayadaha' : 'Trusted shops & kitchens'}
                </h2>
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                <Link
                  href="/shops"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    color: '#0E5A43',
                    fontSize: 13.5,
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  <span>{t('shops')}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                {restaurants.length > 0 ? (
                  <Link
                    href="/restaurants"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      color: '#0E5A43',
                      fontSize: 13.5,
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    <span>{t('restaurants')}</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                ) : null}
              </div>
            </div>

            {shops.length > 0 ? (
              <div className="dk-shops-grid">
                {shops.map((shop) => (
                  <ShopShowcaseCard key={shop.id} shop={shop} />
                ))}
              </div>
            ) : null}

            {restaurants.length > 0 ? (
              <div className="dk-restaurants-grid">
                {restaurants.map((restaurant) => (
                  <RestaurantShowcaseCard key={restaurant.id} restaurant={restaurant} />
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 7. Bottom 4-Column Trust Strip (Matches Reference Footer Lead-in) */}
        <section aria-label="Why shop with Dukaamo" className="dk-trust-strip">
          {[
            {
              icon: <BadgeCheck size={24} strokeWidth={1.8} aria-hidden="true" />,
              title: t('trustedSellers'),
              sub: t('trustedSellersSub'),
            },
            {
              icon: <Truck size={24} strokeWidth={1.8} aria-hidden="true" />,
              title: t('fastDelivery'),
              sub: t('fastDeliverySub'),
            },
            {
              icon: <ShieldCheck size={24} strokeWidth={1.8} aria-hidden="true" />,
              title: t('securePayments'),
              sub: t('securePaymentsSub'),
            },
            {
              icon: <Headset size={24} strokeWidth={1.8} aria-hidden="true" />,
              title: t('support247'),
              sub: t('support247Sub'),
            },
          ].map((pillar) => (
            <div key={pillar.title} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 14,
                  background: '#FFFFFF',
                  border: '1px solid #DCE8E2',
                  color: '#0E5A43',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  boxShadow: '0 4px 12px rgba(14, 90, 67, 0.05)',
                }}
              >
                {pillar.icon}
              </span>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: '#10201B' }}>{pillar.title}</div>
                <div style={{ fontSize: 12.5, color: '#5D6F68', marginTop: 2 }}>{pillar.sub}</div>
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
