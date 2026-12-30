'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { MapPin, Package, Search, Store, Truck } from 'lucide-react';
import type { SupplierSummaryDto } from '@dukaamo/types';
import { EmptyState, SelectField, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';

export default function WholesaleMarketplacePage() {
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState<SupplierSummaryDto[]>([]);
  const [channel, setChannel] = useState<'wholesale' | 'retail'>('wholesale');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate('en', key);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await marketplaceApi.listWholesaleSuppliers({
        channel,
        ...(region.trim() ? { region: region.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        limit: 36,
      });
      setSuppliers(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load suppliers'));
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  }, [channel, region, city, search]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  return (
    <main style={{ minHeight: '100vh', background: '#F8FAFC' }}>
      <section style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 24px 48px', display: 'grid', gap: 20 }}>
        <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 4 }}>
          <h1 className="dk-h1" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Truck size={24} color="#064E3B" aria-hidden="true" />
            {t('wholesaleMarketplace')}
          </h1>
          <p className="dk-caption" style={{ margin: 0 }}>
            {t('browseSuppliers')} — bulk pricing and minimum order quantities are always calculated
            server-side.
          </p>
        </div>

        <div className="dk-card" style={{ padding: 16, display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <SelectField
              id="ws-channel"
              label="Channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as 'wholesale' | 'retail')}
            >
              <option value="wholesale">{t('wholesale')}</option>
              <option value="retail">{t('retail')}</option>
            </SelectField>
            <TextField id="ws-region" label={t('regionFilter')} value={region} onChange={(e) => setRegion(e.target.value)} />
            <TextField id="ws-city" label={t('cityFilter')} value={city} onChange={(e) => setCity(e.target.value)} />
            <TextField
              id="ws-search"
              label={t('search')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search suppliers"
            />
          </div>
          <div>
            <button type="button" className="dk-btn dk-btn-primary dk-btn-sm" onClick={() => setSearch(searchInput)}>
              <Search size={14} aria-hidden="true" style={{ marginRight: 6 }} />
              {t('search')}
            </button>
          </div>
        </div>

        {errorMessage ? (
          <div role="alert" className="dk-card" style={{ padding: 16, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C' }}>
            {errorMessage}
          </div>
        ) : loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            <Skeleton height={200} />
            <Skeleton height={200} />
            <Skeleton height={200} />
          </div>
        ) : suppliers.length === 0 ? (
          <EmptyState title={t('noSuppliersYet')} body="Try a different region, city or search term." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
            {suppliers.map((supplier) => (
              <Link
                key={supplier.businessId}
                href={`/wholesale/${supplier.slug}`}
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <div className="dk-card" style={{ padding: 18, display: 'grid', gap: 12, height: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <div style={{ width: 46, height: 46, borderRadius: 12, background: '#F0FDF4', display: 'grid', placeItems: 'center' }}>
                        <Store size={22} color="#064E3B" aria-hidden="true" />
                      </div>
                      <div>
                        <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 15 }}>{supplier.displayName}</div>
                        <div className="dk-caption" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                          <MapPin size={12} aria-hidden="true" />
                          {supplier.city}, {supplier.region}
                        </div>
                      </div>
                    </div>
                    {supplier.isVerified ? <VerifiedBadge label={t('verified')} /> : null}
                  </div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span className="dk-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Package size={12} aria-hidden="true" />
                      {supplier.wholesaleProductCount} {t('wholesaleProductsCountLabel')}
                    </span>
                    {supplier.supportsWholesale ? <span className="dk-badge dk-badge-wholesale">{t('wholesale')}</span> : null}
                    {supplier.supportsRetail ? <span className="dk-badge">{t('retail')}</span> : null}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
