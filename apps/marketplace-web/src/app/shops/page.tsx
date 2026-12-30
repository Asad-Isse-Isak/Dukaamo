'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { MapPin, Search, ShieldCheck } from 'lucide-react';
import type { ShopProfileDto } from '@dukaamo/types';
import {
  EmptyState,
  SelectField,
  ShopCard,
  Skeleton,
  TextField,
} from '@dukaamo/ui';
import { SOMALIA_REGIONS, translate } from '@dukaamo/shared';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';
import { cachedFetch } from '../../lib/data-cache';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';

export default function PublicShopsPage() {
  const { locale } = useMarketplaceChrome();
  const [loading, setLoading] = useState(true);
  const [shops, setShops] = useState<ShopProfileDto[]>([]);
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [wholesaleOnly, setWholesaleOnly] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const cityOptions = SOMALIA_REGIONS.flatMap((r) => [...r.cities]);

  const loadShops = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const params = {
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(city ? { city } : {}),
        ...(wholesaleOnly ? { wholesaleOnly: true } : {}),
        limit: 24,
      };
      const res = await cachedFetch(
        `shops:${JSON.stringify(params)}`,
        () => marketplaceApi.listPublicShops(params),
        { ttlMs: 60_000, timeoutMs: 4_500 },
      );
      setShops(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load verified shops'));
      setShops([]);
    } finally {
      setLoading(false);
    }
  }, [search, city, wholesaleOnly]);

  useEffect(() => {
    void loadShops();
  }, [loadShops]);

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
              {locale === 'so' ? 'IIBIYEYAAL LA XAQIIJIYAY' : 'VERIFIED STORES'}
            </span>
            <h1 className="dk-section-title" style={{ marginTop: 8 }}>
              {t('publicShopsTitle')}
            </h1>
            <p style={{ margin: '8px 0 0', fontSize: 14, color: '#536760', maxWidth: 500 }}>
              {locale === 'so'
                ? 'Kaliya dukaamada la ansixiyay oo si rasmi ah u shaqeynaya ayaa halkan ka muuqda.'
                : 'KYC-verified retail and wholesale shops actively selling across Somalia.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
            <TextField
              id="shops-search"
              label={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPlaceholder')}
            />
            <SelectField id="shops-city-filter" label={t('cityLabel')} value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">All cities</option>
              {cityOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, color: '#0E5A43', paddingBottom: 11 }}>
              <input
                type="checkbox"
                checked={wholesaleOnly}
                onChange={(e) => setWholesaleOnly(e.target.checked)}
              />
              {t('wholesale')} only
            </label>
            <button
              type="button"
              className="dk-pill-btn dk-pill-btn-primary"
              onClick={() => void loadShops()}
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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: 18 }}>
            <Skeleton height={180} />
            <Skeleton height={180} />
            <Skeleton height={180} />
          </div>
        ) : shops.length === 0 ? (
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
            <EmptyState
              title="No verified shops published yet"
              body="Approved sellers can configure and publish their shop storefronts from Seller Center."
            />
            <Link href="/seller/shop" className="dk-pill-btn dk-pill-btn-primary" style={{ padding: '10px 22px' }}>
              Manage My Shop
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: 18 }}>
            {shops.map((shop) => (
              <div key={shop.id} style={{ display: 'grid', gap: 8 }}>
                <ShopCard
                  name={shop.displayName}
                  category={
                    shop.supportsWholesale && shop.supportsRetail
                      ? `${t('retail')} & ${t('wholesale')}`
                      : shop.supportsWholesale
                        ? t('wholesale')
                        : t('retail')
                  }
                  city={`${shop.city}, ${shop.region}`}
                  verifiedLabel={t('verifiedSeller')}
                  logoUrl={shop.logoUrl}
                  locale={locale}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 6px' }}>
                  <span style={{ fontSize: 12, color: '#5D6F68', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} aria-hidden="true" />
                    {shop.addressLine}
                  </span>
                  <Link
                    href={`/shops/${shop.slug}`}
                    style={{ fontSize: 13, fontWeight: 700, color: '#0E5A43', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                  >
                    <ShieldCheck size={14} aria-hidden="true" />
                    Visit storefront
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
