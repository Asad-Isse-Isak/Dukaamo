'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import type { CategoryDto } from '@dukaamo/types';
import { EmptyState, Skeleton, TextField } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { CategoryVisual } from '../../components/category-visual';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';
import { cachedFetch } from '../../lib/data-cache';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';

export default function PublicCategoriesPage() {
  const { locale } = useMarketplaceChrome();
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [search, setSearch] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const q = search.trim();
      const res = await cachedFetch(
        `categories:${q || 'all'}`,
        () =>
          marketplaceApi.listCatalogCategories({
            ...(q ? { search: q } : {}),
            limit: 100,
          }),
        { ttlMs: 120_000, timeoutMs: 4_500 },
      );
      setCategories(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load categories'));
      setCategories([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const parents = categories.filter((c) => !c.parentId);
  const childrenOf = (parentId: string) => categories.filter((c) => c.parentId === parentId);

  return (
    <main style={{ background: '#FFFFFF', minHeight: '70vh' }}>
      <section
        className="dk-marketplace-container"
        style={{ paddingTop: 28, paddingBottom: 24, display: 'grid', gap: 24 }}
      >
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
              {locale === 'so' ? 'QAYBAHEENA' : 'OUR CATEGORIES'}
            </span>
            <h1 className="dk-section-title" style={{ marginTop: 8 }}>
              {t('categoryDiscovery')}
            </h1>
            <p style={{ margin: '8px 0 0', fontSize: 14, color: '#536760', maxWidth: 480 }}>
              {locale === 'so'
                ? 'Sahami dhammaan qaybaha Dukaamo oo si toos ah ugu gudub alaabta.'
                : 'Explore every active DUKAAMO category and jump straight into filtered products.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap', minWidth: 'min(320px, 100%)' }}>
            <div style={{ flex: '1 1 210px' }}>
              <TextField
                id="categories-search"
                label={t('search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('searchPlaceholder')}
              />
            </div>
            <button
              type="button"
              className="dk-pill-btn dk-pill-btn-primary"
              onClick={() => void loadCategories()}
              style={{ minHeight: 44, padding: '0 20px', fontSize: 13.5 }}
            >
              <Search size={14} aria-hidden="true" />
              <span>{t('search')}</span>
            </button>
          </div>
        </div>

        {errorMessage ? (
          <div role="alert" style={{ padding: 16, borderRadius: 14, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C' }}>
            {errorMessage}
          </div>
        ) : loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 18 }}>
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} height={190} />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <EmptyState title="No categories yet" body="Catalog categories are managed by DUKAAMO administrators." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 20 }}>
            {parents.map((parent) => {
              const children = childrenOf(parent.id);
              return (
                <article
                  key={parent.id}
                  style={{
                    borderRadius: 20,
                    background: '#FFFFFF',
                    border: '1px solid #E5ECE8',
                    padding: 20,
                    display: 'grid',
                    gap: 14,
                    boxShadow: '0 6px 20px rgba(13, 46, 37, 0.04)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div
                      style={{
                        width: 72,
                        height: 72,
                        borderRadius: 18,
                        background: '#F2F7F5',
                        border: '1px solid #E3EDE8',
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <CategoryVisual category={parent} />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#10201B' }}>
                        {locale === 'so' ? parent.nameSo : parent.nameEn}
                      </h2>
                      <Link
                        href={`/products?category=${encodeURIComponent(parent.slug)}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          marginTop: 4,
                          color: '#0E5A43',
                          fontSize: 13,
                          fontWeight: 700,
                          textDecoration: 'none',
                        }}
                      >
                        <span>{t('viewAll')}</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                  {children.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {children.map((child) => (
                        <Link
                          key={child.id}
                          href={`/products?category=${encodeURIComponent(child.slug)}`}
                          style={{
                            padding: '6px 12px',
                            borderRadius: 999,
                            background: '#F4F8F6',
                            border: '1px solid #E3ECE8',
                            color: '#1C2E28',
                            fontSize: 12.5,
                            fontWeight: 600,
                            textDecoration: 'none',
                          }}
                        >
                          {locale === 'so' ? child.nameSo : child.nameEn}
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p style={{ margin: 0, fontSize: 13, color: '#5D6F68' }}>
                      {parent.description || 'Browse products in this category.'}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
