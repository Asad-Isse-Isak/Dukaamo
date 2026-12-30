'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { BrandDto, CategoryDto, ProductSummaryDto } from '@dukaamo/types';
import { EmptyState, SelectField, Skeleton, SponsoredBadge, TextField } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { StorefrontProductCard } from '../../components/storefront-product-card';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';
import { cachedFetch } from '../../lib/data-cache';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';

type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'popular' | 'rating';

export default function PublicProductsPage() {
  const { locale } = useMarketplaceChrome();
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [channel, setChannel] = useState<'' | 'retail' | 'wholesale'>('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get('category');
    const br = params.get('brand');
    const q = params.get('search');
    const ch = params.get('channel');
    const sort = params.get('sortBy');
    if (cat) setCategory(cat);
    if (br) setBrand(br);
    if (q) {
      setSearch(q);
      setSearchInput(q);
    }
    if (ch === 'retail' || ch === 'wholesale') setChannel(ch);
    if (sort === 'newest' || sort === 'price_asc' || sort === 'price_desc' || sort === 'popular' || sort === 'rating') {
      setSortBy(sort);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const params = {
        ...(category ? { category } : {}),
        ...(brand ? { brand } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(channel ? { channel } : {}),
        ...(minPrice.trim() ? { minPrice: Number(minPrice) } : {}),
        ...(maxPrice.trim() ? { maxPrice: Number(maxPrice) } : {}),
        sortBy,
        limit: 24,
      };
      const res = await cachedFetch(
        `products:${JSON.stringify(params)}`,
        () => marketplaceApi.listCatalogProducts(params),
        { ttlMs: 45_000, timeoutMs: 4_500 },
      );
      setProducts(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load products'));
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [category, brand, search, channel, minPrice, maxPrice, sortBy]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    Promise.all([
      cachedFetch('catalog:categories:100', () => marketplaceApi.listCatalogCategories({ limit: 100 }), { ttlMs: 120_000 }).catch(() => ({ items: [] as CategoryDto[] })),
      cachedFetch('catalog:brands:100', () => marketplaceApi.listCatalogBrands({ limit: 100 }), { ttlMs: 120_000 }).catch(() => ({ items: [] as BrandDto[] })),
    ]).then(([catRes, brandRes]) => {
      setCategories(catRes.items);
      setBrands(brandRes.items);
    });
  }, []);

  function applySearch() {
    setSearch(searchInput);
  }

  function clearAll() {
    setCategory('');
    setBrand('');
    setChannel('');
    setSearch('');
    setSearchInput('');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('newest');
  }

  const hasActiveFilters = Boolean(category || brand || channel || search || minPrice || maxPrice);
  const topCategories = categories.filter((c) => !c.parentId).slice(0, 8);
  const sponsoredCount = products.filter((p) => p.sponsored).length;

  return (
    <main style={{ background: '#FFFFFF', minHeight: '70vh' }}>
      <section
        className="dk-marketplace-container"
        style={{ paddingTop: 28, paddingBottom: 24, display: 'grid', gap: 24 }}
      >
        {/* Clean Sage Header Banner */}
        <div
          style={{
            borderRadius: 22,
            background: 'linear-gradient(125deg, #F0F6F3 0%, #F8FBFA 100%)',
            border: '1px solid #E3EDE8',
            padding: 'clamp(22px, 3.5vw, 34px)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <span className="dk-eyebrow">
              {locale === 'so' ? 'SUUQA DUKAAMO' : 'MARKETPLACE CATALOG'}
            </span>
            <h1 className="dk-section-title" style={{ marginTop: 8 }}>
              {t('browseProducts')}
            </h1>
            <p style={{ margin: '8px 0 0', fontSize: 14, color: '#536760', maxWidth: 520 }}>
              {locale === 'so'
                ? 'Alaab la xaqiijiyay oo ka timid dukaamo iyo qaybiyeyaal la aamini karo.'
                : 'Published retail and wholesale products from verified Dukaamo sellers.'}
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {sponsoredCount > 0 ? <SponsoredBadge locale={locale} /> : null}
            <span
              style={{
                padding: '6px 14px',
                borderRadius: 999,
                background: '#FFFFFF',
                border: '1px solid #DCE8E2',
                fontSize: 12.5,
                fontWeight: 700,
                color: '#0E5A43',
              }}
            >
              {products.length} {t('resultsCountLabel')}
            </span>
          </div>
        </div>

        {/* Quick Category Pill Chips */}
        {topCategories.length > 0 ? (
          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
            <button
              type="button"
              onClick={() => setCategory('')}
              className="dk-pill-btn"
              style={{
                padding: '8px 16px',
                fontSize: 13,
                whiteSpace: 'nowrap',
                background: !category ? '#0E5A43' : '#F2F7F5',
                color: !category ? '#FFFFFF' : '#1F332C',
                borderColor: !category ? '#0E5A43' : '#E2ECE7',
                boxShadow: 'none',
              }}
            >
              {t('allCategories')}
            </button>
            {topCategories.map((c) => {
              const active = category === c.slug;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(active ? '' : c.slug)}
                  className="dk-pill-btn"
                  style={{
                    padding: '8px 16px',
                    fontSize: 13,
                    whiteSpace: 'nowrap',
                    background: active ? '#0E5A43' : '#F2F7F5',
                    color: active ? '#FFFFFF' : '#1F332C',
                    borderColor: active ? '#0E5A43' : '#E2ECE7',
                    boxShadow: 'none',
                  }}
                >
                  {locale === 'so' ? c.nameSo : c.nameEn}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Clean Filter Panel */}
        <div
          style={{
            borderRadius: 18,
            background: '#FFFFFF',
            border: '1px solid #E5ECE8',
            padding: 18,
            display: 'grid',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0E5A43', fontWeight: 700, fontSize: 13.5 }}>
              <SlidersHorizontal size={15} aria-hidden="true" />
              {t('filtersLabel')}
            </div>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAll}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'transparent',
                  border: 0,
                  color: '#5D6F68',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <X size={13} aria-hidden="true" />
                {t('clearFilters')}
              </button>
            ) : null}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            <SelectField id="pf-category" label={t('categories')} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {locale === 'so' ? c.nameSo : c.nameEn}
                </option>
              ))}
            </SelectField>
            <SelectField id="pf-brand" label={t('brandsLabel')} value={brand} onChange={(e) => setBrand(e.target.value)}>
              <option value="">All brands</option>
              {brands.map((b) => (
                <option key={b.id} value={b.slug}>
                  {b.name}
                </option>
              ))}
            </SelectField>
            <SelectField id="pf-channel" label="Channel" value={channel} onChange={(e) => setChannel(e.target.value as '' | 'retail' | 'wholesale')}>
              <option value="">Retail & Wholesale</option>
              <option value="retail">{t('retail')}</option>
              <option value="wholesale">{t('wholesale')}</option>
            </SelectField>
            <TextField
              id="pf-search"
              label={t('search')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('searchPlaceholder')}
            />
            <TextField id="pf-min" label={t('minPriceLabel')} value={minPrice} onChange={(e) => setMinPrice(e.target.value)} inputMode="numeric" />
            <TextField id="pf-max" label={t('maxPriceLabel')} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} inputMode="numeric" />
            <SelectField id="pf-sort" label={t('sortByLabel')} value={sortBy} onChange={(e) => setSortBy(e.target.value as SortOption)}>
              <option value="newest">{t('newest')}</option>
              <option value="price_asc">{t('priceLowHigh')}</option>
              <option value="price_desc">{t('priceHighLow')}</option>
              <option value="popular">{t('mostPopular')}</option>
              <option value="rating">{t('topRated')}</option>
            </SelectField>
          </div>
          <div>
            <button
              type="button"
              className="dk-pill-btn dk-pill-btn-primary"
              onClick={applySearch}
              style={{ padding: '10px 20px', fontSize: 13.5 }}
            >
              <Search size={14} aria-hidden="true" />
              <span>{t('search')}</span>
            </button>
          </div>
        </div>

        {errorMessage ? (
          <div role="alert" style={{ padding: 16, borderRadius: 14, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', fontSize: 14 }}>
            {errorMessage}
          </div>
        ) : loading ? (
          <div className="dk-products-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <Skeleton key={i} height={340} />
            ))}
          </div>
        ) : products.length === 0 ? (
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
            <EmptyState title="No products match your filters" body="Try clearing filters or searching a different term." />
            <Link href="/products" onClick={clearAll} className="dk-pill-btn dk-pill-btn-outline" style={{ padding: '10px 20px' }}>
              {t('clearFilters')}
            </Link>
          </div>
        ) : (
          <div className="dk-products-grid">
            {products.map((product) => (
              <StorefrontProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
