'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Clock, MapPin, ShieldCheck, Store, Truck } from 'lucide-react';
import type { ShopProfileDto } from '@dukaamo/types';
import { EmptyState, Skeleton, VerifiedBadge } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';

export default function PublicShopDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === 'string' ? params.slug : '';
  const [loading, setLoading] = useState(true);
  const [shop, setShop] = useState<ShopProfileDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }
    let active = true;
    marketplaceApi
      .getPublicShop(slug)
      .then((res) => {
        if (!active) return;
        setShop(res);
        setErrorMessage(null);
      })
      .catch((err) => {
        if (!active) return;
        setShop(null);
        setErrorMessage(extractErrorMessage(err, 'Verified shop storefront not found'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <main style={{ minHeight: '100vh', background: '#F8FAFC' }}>
      <section style={{ maxWidth: 1120, margin: '0 auto', padding: '28px 24px 48px', display: 'grid', gap: 20 }}>
        {loading ? (
          <Skeleton height={220} />
        ) : !shop ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <EmptyState
              title="Shop unavailable"
              body={errorMessage ?? 'This shop is either unpublished or not verified.'}
            />
            <Link href="/shops" className="dk-btn dk-btn-primary dk-btn-sm" style={{ width: 'fit-content' }}>
              Browse Verified Shops
            </Link>
          </div>
        ) : (
          <>
            <div
              className="dk-card"
              style={{
                padding: 24,
                background: 'linear-gradient(135deg, #064E3B 0%, #047857 100%)',
                color: '#FFFFFF',
                display: 'grid',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 52, height: 52, borderRadius: 14, background: 'rgba(255,255,255,0.16)', display: 'grid', placeItems: 'center' }}>
                    <Store size={26} aria-hidden="true" />
                  </div>
                  <div>
                    <h1 className="dk-h1" style={{ margin: 0, color: '#FFFFFF' }}>
                      {shop.displayName}
                    </h1>
                    {shop.tagline ? (
                      <p style={{ margin: '4px 0 0', fontSize: 14, opacity: 0.9 }}>{shop.tagline}</p>
                    ) : null}
                  </div>
                </div>
                <VerifiedBadge label={translate('en', 'verifiedSeller')} />
              </div>

              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 13 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={14} aria-hidden="true" />
                  {shop.addressLine}, {shop.city}, {shop.region}
                </span>
                {shop.supportsRetail ? (
                  <span className="dk-badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#FFFFFF' }}>
                    {translate('en', 'retail')}
                  </span>
                ) : null}
                {shop.supportsWholesale ? (
                  <span className="dk-badge" style={{ background: '#10B981', color: '#FFFFFF' }}>
                    {translate('en', 'wholesale')}
                  </span>
                ) : null}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 8 }}>
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldCheck size={18} color="#064E3B" aria-hidden="true" />
                  About Storefront
                </h2>
                <p className="dk-body" style={{ margin: 0, fontSize: 14 }}>
                  {shop.description || 'Verified DUKAAMO seller storefront. Product catalog opens in Phase 10.'}
                </p>
              </div>

              <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 8 }}>
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Truck size={18} color="#064E3B" aria-hidden="true" />
                  Store Policies
                </h2>
                <p className="dk-caption" style={{ margin: 0, fontSize: 13 }}>
                  <strong>Shipping:</strong> {shop.shippingPolicy || 'Standard DUKAAMO delivery rules apply.'}
                </p>
                <p className="dk-caption" style={{ margin: 0, fontSize: 13 }}>
                  <strong>Returns:</strong> {shop.returnPolicy || 'Protected under DUKAAMO buyer return policy.'}
                </p>
              </div>

              <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 8 }}>
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={18} color="#064E3B" aria-hidden="true" />
                  {translate('en', 'operatingHoursLabel')}
                </h2>
                {Object.keys(shop.operatingHours).length === 0 ? (
                  <p className="dk-caption" style={{ margin: 0, fontSize: 13 }}>
                    Operating hours not configured yet.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                    {Object.entries(shop.operatingHours).map(([day, val]) =>
                      val ? (
                        <div key={day} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ textTransform: 'uppercase', fontWeight: 600 }}>{day}</span>
                          <span>{val.closed ? 'Closed' : `${val.open} – ${val.close}`}</span>
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
