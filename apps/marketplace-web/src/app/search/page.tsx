'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Tag, X } from 'lucide-react';
import type {
  CatalogDiscoveryFacetsDto,
  CatalogSearchSuggestionsDto,
  ProductSummaryDto,
} from '@dukaamo/types';
import { EmptyState, SelectField, Skeleton, SponsoredBadge } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { StorefrontProductCard } from '../../components/storefront-product-card';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';

type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'popular' | 'rating';

const SORT_KEYS: Array<{ value: SortOption; key: Parameters<typeof translate>[1] }> = [
  { value: 'newest', key: 'newest' },
  { value: 'price_asc', key: 'priceLowHigh' },
  { value: 'price_desc', key: 'priceHighLow' },
  { value: 'popular', key: 'mostPopular' },
  { value: 'rating', key: 'topRated' },
];

export default function SearchDiscoveryPage() {
  const { locale, searchQuery: query, setSearchQuery: setQuery, searchSubmission } = useMarketplaceChrome();
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const [submittedQuery, setSubmittedQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CatalogSearchSuggestionsDto | null>(null);

  const [facets, setFacets] = useState<CatalogDiscoveryFacetsDto | null>(null);
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [channel, setChannel] = useState<'' | 'retail' | 'wholesale'>('');
  const [inStock, setInStock] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const lastSearchSubmissionNonce = useRef(searchSubmission?.nonce ?? null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') ?? params.get('search');
    if (q) {
      setQuery(q);
      setSubmittedQuery(q);
    }
  }, [setQuery]);

  useEffect(() => {
    if (!searchSubmission || lastSearchSubmissionNonce.current === searchSubmission.nonce) return;
    lastSearchSubmissionNonce.current = searchSubmission.nonce;
    setSubmittedQuery(searchSubmission.term);
    setQuery(searchSubmission.term);
    setSuggestions(null);
  }, [searchSubmission, setQuery]);

  // Debounced typeahead suggestions
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setSuggestions(null);
      return;
    }
    const handle = setTimeout(() => {
      marketplaceApi
        .getCatalogSearchSuggestions(term, 8)
        .then((res) => setSuggestions(res))
        .catch(() => setSuggestions(null));
    }, 250);
    return () => clearTimeout(handle);
  }, [query]);

  const filterParams = useMemo(
    () => ({
      ...(submittedQuery.trim() ? { search: submittedQuery.trim() } : {}),
      ...(category ? { category } : {}),
      ...(brand ? { brand } : {}),
      ...(channel ? { channel } : {}),
      ...(inStock ? { inStock: true } : {}),
      ...(minRating.trim() ? { minRating: Number(minRating) } : {}),
      ...(minPrice.trim() ? { minPrice: Number(minPrice) } : {}),
      ...(maxPrice.trim() ? { maxPrice: Number(maxPrice) } : {}),
    }),
    [submittedQuery, category, brand, channel, inStock, minRating, minPrice, maxPrice],
  );

  const loadResults = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [facetRes, productRes] = await Promise.all([
        marketplaceApi.getDiscoveryFacets(filterParams).catch(() => null),
        marketplaceApi.listCatalogProducts({ ...filterParams, sortBy, limit: 24 }),
      ]);
      setFacets(facetRes);
      setProducts(productRes.items);
      setTotal(productRes.meta.total);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load search results'));
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [filterParams, sortBy]);

  useEffect(() => {
    void loadResults();
  }, [loadResults]);

  function clearFilters() {
    setCategory('');
    setBrand('');
    setChannel('');
    setInStock(false);
    setMinRating('');
    setMinPrice('');
    setMaxPrice('');
  }

  const activeFilters =
    Boolean(category) ||
    Boolean(brand) ||
    Boolean(channel) ||
    inStock ||
    Boolean(minRating) ||
    Boolean(minPrice) ||
    Boolean(maxPrice);

  const hasSponsored = products.some((p) => p.sponsored);

  return (
    <main style={{ background: '#FFFFFF', minHeight: '70vh' }}>
      <section
        className="dk-marketplace-container"
        style={{ paddingTop: 28, paddingBottom: 24, display: 'grid', gap: 22 }}
      >
        {/* Typeahead suggestions panel */}
        {suggestions &&
        (suggestions.products.length > 0 ||
          suggestions.categories.length > 0 ||
          suggestions.brands.length > 0) ? (
          <div
            style={{
              borderRadius: 18,
              border: '1px solid #E3EDE8',
              background: '#F8FBFA',
              padding: 16,
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0E5A43', fontWeight: 700, fontSize: 13 }}>
              <Tag size={14} aria-hidden="true" />
              {t('suggestionsLabel')}
            </div>
            {suggestions.products.length > 0 ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#5D6F68' }}>
                  {t('suggestedProductsLabel')}:
                </span>
                {suggestions.products.map((item) => (
                  <Link
                    key={item.id}
                    href={`/products/${item.slug}`}
                    style={{
                      textDecoration: 'none',
                      color: '#10201B',
                      fontSize: 13,
                      padding: '4px 12px',
                      borderRadius: 999,
                      background: '#FFFFFF',
                      border: '1px solid #DCE8E2',
                    }}
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            ) : null}
            {suggestions.categories.length > 0 ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#5D6F68' }}>
                  {t('suggestedCategoriesLabel')}:
                </span>
                {suggestions.categories.map((item) => (
                  <Link
                    key={item.id}
                    href={`/products?category=${encodeURIComponent(item.slug)}`}
                    className="dk-badge dk-badge-verified"
                    style={{ textDecoration: 'none' }}
                  >
                    {locale === 'so' ? item.nameSo : item.nameEn}
                  </Link>
                ))}
              </div>
            ) : null}
            {suggestions.brands.length > 0 ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#5D6F68' }}>
                  {t('suggestedBrandsLabel')}:
                </span>
                {suggestions.brands.map((item) => (
                  <Link
                    key={item.id}
                    href={`/products?brand=${encodeURIComponent(item.slug)}`}
                    className="dk-badge"
                    style={{ textDecoration: 'none', background: '#FFFFFF', border: '1px solid #DCE8E2' }}
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            ) : null}
            {suggestions.products.length === 0 &&
            suggestions.categories.length === 0 &&
            suggestions.brands.length === 0 ? (
              <span className="dk-caption">{t('noSuggestions')}</span>
            ) : null}
          </div>
        ) : null}

        {/* Search Results Header Banner */}
        <div
          style={{
            borderRadius: 22,
            background: 'linear-gradient(125deg, #F0F6F3 0%, #F8FBFA 100%)',
            border: '1px solid #E3EDE8',
            padding: 'clamp(22px, 3vw, 30px)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div>
            <span className="dk-eyebrow">
              {locale === 'so' ? 'RAADINTA' : 'DISCOVERY'}
            </span>
            <h1 className="dk-section-title" style={{ marginTop: 8 }}>
              {t('searchResults')}
            </h1>
            <p style={{ margin: '6px 0 0', fontSize: 14, color: '#536760' }}>
              {submittedQuery.trim() ? `“${submittedQuery.trim()}” — ` : ''}
              {total} {t('resultsCountLabel')}
            </p>
          </div>
          {hasSponsored ? <SponsoredBadge locale={locale} /> : null}
        </div>

        <div className="dk-search-layout">
          <aside
            style={{
              borderRadius: 18,
              background: '#FFFFFF',
              border: '1px solid #E5ECE8',
              padding: 18,
              display: 'grid',
              gap: 14,
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#0E5A43', fontWeight: 700, fontSize: 13.5 }}>
                <SlidersHorizontal size={15} aria-hidden="true" />
                {t('filtersLabel')}
              </div>
              {activeFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'transparent',
                    border: 0,
                    color: '#5D6F68',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <X size={13} aria-hidden="true" />
                  {t('clearFilters')}
                </button>
              ) : null}
            </div>

            <SelectField id="sf-category" label={t('categories')} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{t('allLabel')}</option>
              {(facets?.categories ?? []).map((c) => (
                <option key={c.slug} value={c.slug}>
                  {locale === 'so' ? c.nameSo : c.nameEn} ({c.count})
                </option>
              ))}
            </SelectField>

            <SelectField id="sf-brand" label={t('brandsLabel')} value={brand} onChange={(e) => setBrand(e.target.value)}>
              <option value="">{t('allLabel')}</option>
              {(facets?.brands ?? []).map((b) => (
                <option key={b.slug} value={b.slug}>
                  {b.name} ({b.count})
                </option>
              ))}
            </SelectField>

            <SelectField
              id="sf-channel"
              label={t('channelFilterLabel')}
              value={channel}
              onChange={(e) => setChannel(e.target.value as '' | 'retail' | 'wholesale')}
            >
              <option value="">{t('allLabel')}</option>
              <option value="retail">
                {t('retail')} ({facets?.channels.retail ?? 0})
              </option>
              <option value="wholesale">
                {t('wholesale')} ({facets?.channels.wholesale ?? 0})
              </option>
            </SelectField>

            <label className="dk-field" htmlFor="sf-instock" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <input
                id="sf-instock"
                type="checkbox"
                checked={inStock}
                onChange={(e) => setInStock(e.target.checked)}
              />
              <span className="dk-label" style={{ margin: 0 }}>
                {t('inStock')} ({facets?.availability.inStock ?? 0})
              </span>
            </label>

            <SelectField id="sf-rating" label={t('minRatingLabel')} value={minRating} onChange={(e) => setMinRating(e.target.value)}>
              <option value="">{t('allLabel')}</option>
              <option value="4">4★ & up</option>
              <option value="3">3★ & up</option>
              <option value="2">2★ & up</option>
            </SelectField>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <label className="dk-field" htmlFor="sf-minprice">
                <span className="dk-label">{t('minPriceLabel')}</span>
                <input
                  id="sf-minprice"
                  className="dk-input"
                  inputMode="numeric"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder={facets?.priceRange.min !== null && facets?.priceRange.min !== undefined ? String(facets.priceRange.min) : ''}
                />
              </label>
              <label className="dk-field" htmlFor="sf-maxprice">
                <span className="dk-label">{t('maxPriceLabel')}</span>
                <input
                  id="sf-maxprice"
                  className="dk-input"
                  inputMode="numeric"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder={facets?.priceRange.max !== null && facets?.priceRange.max !== undefined ? String(facets.priceRange.max) : ''}
                />
              </label>
            </div>
          </aside>

          <div style={{ display: 'grid', gap: 16, minWidth: 0 }}>
            <div style={{ maxWidth: 230, marginLeft: 'auto' }}>
              <SelectField
                id="sf-sort"
                label={t('sortByLabel')}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
              >
                {SORT_KEYS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {t(option.key)}
                  </option>
                ))}
              </SelectField>
            </div>

            {errorMessage ? (
              <div
                role="alert"
                style={{ padding: 16, borderRadius: 14, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C' }}
              >
                {errorMessage}
              </div>
            ) : loading ? (
              <div className="dk-products-grid">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <Skeleton key={i} height={330} />
                ))}
              </div>
            ) : products.length === 0 ? (
              <EmptyState title="No products match your search" body="Try another keyword or clear your filters." />
            ) : (
              <div className="dk-products-grid">
                {products.map((product) => (
                  <StorefrontProductCard key={product.id} product={product} />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
