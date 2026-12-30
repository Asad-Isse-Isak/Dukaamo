'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Clock, MapPin, Search } from 'lucide-react';
import type { RestaurantProfileDto } from '@dukaamo/types';
import {
  EmptyState,
  RestaurantCard,
  SelectField,
  Skeleton,
  TextField,
} from '@dukaamo/ui';
import { SOMALIA_REGIONS, translate } from '@dukaamo/shared';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';
import { cachedFetch } from '../../lib/data-cache';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';

export default function PublicRestaurantsPage() {
  const { locale } = useMarketplaceChrome();
  const [loading, setLoading] = useState(true);
  const [restaurants, setRestaurants] = useState<RestaurantProfileDto[]>([]);
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const cityOptions = SOMALIA_REGIONS.flatMap((r) => [...r.cities]);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const params = {
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(city ? { city } : {}),
        ...(cuisine.trim() ? { cuisine: cuisine.trim() } : {}),
        limit: 24,
      };
      const res = await cachedFetch(
        `restaurants:${JSON.stringify(params)}`,
        () => marketplaceApi.listPublicRestaurants(params),
        { ttlMs: 60_000, timeoutMs: 4_500 },
      );
      setRestaurants(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load verified restaurants'));
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  }, [search, city, cuisine]);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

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
              {locale === 'so' ? 'MAQAAYADAHA LA XAQIIJIYAY' : 'LOCAL KITCHENS'}
            </span>
            <h1 className="dk-section-title" style={{ marginTop: 8 }}>
              {t('publicRestaurantsTitle')}
            </h1>
            <p style={{ margin: '8px 0 0', fontSize: 14, color: '#536760', maxWidth: 480 }}>
              {locale === 'so'
                ? 'Maqaayado iyo ganacsiyo cunto oo ay xaqiijiyeen maamulka Dukaamo.'
                : 'Verified food and hospitality businesses cleared by DUKAAMO verification admins.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
            <TextField
              id="restaurants-search"
              label={t('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('searchPlaceholder')}
            />
            <SelectField id="restaurants-city-filter" label={t('cityLabel')} value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">All cities</option>
              {cityOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>
            <label style={{ display: 'grid', gap: 4, fontSize: 13, fontWeight: 600, color: '#0E5A43' }}>
              {t('cuisineTypeLabel')}
              <input
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="Somali, Grill..."
                className="dk-input"
                style={{ minHeight: 44, width: 160 }}
              />
            </label>
            <button
              type="button"
              className="dk-pill-btn dk-pill-btn-primary"
              onClick={() => void loadRestaurants()}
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
            <Skeleton height={210} />
            <Skeleton height={210} />
          </div>
        ) : restaurants.length === 0 ? (
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
            <EmptyState
              title="No verified restaurants published yet"
              body="Approved restaurant partners can publish hours, cuisine, and prep time from Seller Center."
            />
            <Link href="/seller/shop" className="dk-pill-btn dk-pill-btn-primary" style={{ padding: '10px 22px' }}>
              Manage My Restaurant
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: 18 }}>
            {restaurants.map((rest) => (
              <div key={rest.id} style={{ display: 'grid', gap: 8 }}>
                <RestaurantCard
                  name={rest.displayName}
                  area={`${rest.cuisineType} · ${rest.city} · ${rest.prepTimeMinutes} min`}
                  verifiedLabel={t('verifiedSeller')}
                  imageUrl={rest.bannerUrl ?? rest.logoUrl}
                  locale={locale}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 6px' }}>
                  <span style={{ fontSize: 12, color: '#5D6F68', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} aria-hidden="true" />
                    {rest.city} · Min ${rest.minOrderUsd}
                  </span>
                  <Link
                    href={`/restaurants/${rest.slug}`}
                    style={{ fontSize: 13, fontWeight: 700, color: '#0E5A43', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                  >
                    <Clock size={14} aria-hidden="true" />
                    View kitchen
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
