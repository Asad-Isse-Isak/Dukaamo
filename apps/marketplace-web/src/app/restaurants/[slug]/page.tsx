'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Clock, MapPin, UtensilsCrossed } from 'lucide-react';
import type { RestaurantProfileDto } from '@dukaamo/types';
import { EmptyState, Skeleton, VerifiedBadge } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';

export default function PublicRestaurantDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === 'string' ? params.slug : '';
  const [loading, setLoading] = useState(true);
  const [restaurant, setRestaurant] = useState<RestaurantProfileDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }
    let active = true;
    marketplaceApi
      .getPublicRestaurant(slug)
      .then((res) => {
        if (!active) return;
        setRestaurant(res);
        setErrorMessage(null);
      })
      .catch((err) => {
        if (!active) return;
        setRestaurant(null);
        setErrorMessage(extractErrorMessage(err, 'Verified restaurant storefront not found'));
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
        ) : !restaurant ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <EmptyState
              title="Restaurant unavailable"
              body={errorMessage ?? 'This restaurant is either unpublished or awaiting verification.'}
            />
            <Link href="/restaurants" className="dk-btn dk-btn-primary dk-btn-sm" style={{ width: 'fit-content' }}>
              Browse Verified Restaurants
            </Link>
          </div>
        ) : (
          <>
            <div
              className="dk-card"
              style={{
                padding: 24,
                background: 'linear-gradient(135deg, #064E3B 0%, #059669 100%)',
                color: '#FFFFFF',
                display: 'grid',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 52, height: 52, borderRadius: 14, background: 'rgba(255,255,255,0.16)', display: 'grid', placeItems: 'center' }}>
                    <UtensilsCrossed size={26} aria-hidden="true" />
                  </div>
                  <div>
                    <h1 className="dk-h1" style={{ margin: 0, color: '#FFFFFF' }}>
                      {restaurant.displayName}
                    </h1>
                    <p style={{ margin: '4px 0 0', fontSize: 14, opacity: 0.9 }}>
                      {restaurant.cuisineType} · Prep ~{restaurant.prepTimeMinutes} min · Min ${restaurant.minOrderUsd}
                    </p>
                  </div>
                </div>
                <VerifiedBadge label={translate('en', 'verifiedSeller')} />
              </div>

              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={14} aria-hidden="true" />
                  {restaurant.addressLine}, {restaurant.city}, {restaurant.region}
                </span>
                {restaurant.deliveryAvailable ? (
                  <span className="dk-badge" style={{ background: '#10B981', color: '#FFFFFF' }}>Delivery</span>
                ) : null}
                {restaurant.takeawayAvailable ? (
                  <span className="dk-badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#FFFFFF' }}>Takeaway</span>
                ) : null}
                {restaurant.dineInAvailable ? (
                  <span className="dk-badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#FFFFFF' }}>Dine-in</span>
                ) : null}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 8 }}>
                <h2 className="dk-h3" style={{ margin: 0 }}>Kitchen Overview</h2>
                <p className="dk-body" style={{ margin: 0, fontSize: 14 }}>
                  {restaurant.description || 'Verified DUKAAMO restaurant partner. Menu management opens in Phase 10.'}
                </p>
                {restaurant.deliveryFeeNote ? (
                  <p className="dk-caption" style={{ margin: 0, fontSize: 13 }}>
                    <strong>Delivery note:</strong> {restaurant.deliveryFeeNote}
                  </p>
                ) : null}
              </div>
              <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 8 }}>
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={18} color="#064E3B" aria-hidden="true" />
                  {translate('en', 'operatingHoursLabel')}
                </h2>
                {Object.keys(restaurant.operatingHours).length === 0 ? (
                  <p className="dk-caption" style={{ margin: 0, fontSize: 13 }}>
                    Opening hours not configured yet.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 4, fontSize: 13 }}>
                    {Object.entries(restaurant.operatingHours).map(([day, val]) =>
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
