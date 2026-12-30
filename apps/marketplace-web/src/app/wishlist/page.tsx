'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Heart, Package, ShoppingCart, Trash2 } from 'lucide-react';
import type { WishlistDto, WishlistItemDto } from '@dukaamo/types';
import { EmptyState, Skeleton } from '@dukaamo/ui';
import { translate, type Locale } from '@dukaamo/shared';
import { useRequireAuth } from '../../lib/use-require-auth';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';
import { DashboardAuthGate } from '../../components/dashboard-shell';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';

export default function WishlistPage() {
  const { loading: authLoading, user, error: authError } = useRequireAuth();
  const { refreshCartCount } = useMarketplaceChrome();
  const [locale] = useState<Locale>('en');
  const [wishlist, setWishlist] = useState<WishlistDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadWishlist = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      setWishlist(await marketplaceApi.getWishlist());
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load your wishlist'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadWishlist();
  }, [user, loadWishlist]);

  const removeItem = useCallback(async (item: WishlistItemDto) => {
    setPendingId(item.id);
    setErrorMessage(null);
    setNotice(null);
    try {
      setWishlist(await marketplaceApi.removeWishlistItem(item.id));
      setNotice(translate('en', 'removedFromWishlist'));
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Could not remove the item'));
    } finally {
      setPendingId(null);
    }
  }, []);

  const moveToCart = useCallback(async (item: WishlistItemDto) => {
    setPendingId(item.id);
    setErrorMessage(null);
    setNotice(null);
    try {
      await marketplaceApi.addCartItem({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
      });
      setWishlist(await marketplaceApi.removeWishlistItem(item.id));
      void refreshCartCount();
      setNotice(translate('en', 'addedToCart'));
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Could not move the item to your cart'));
    } finally {
      setPendingId(null);
    }
  }, [refreshCartCount]);

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  const showAuthGate = false;

  return (
    <main style={{ minHeight: '70vh', background: '#F5F9F7' }}>
      <section style={{ maxWidth: 1120, margin: '0 auto', padding: '28px 24px 48px', display: 'grid', gap: 20 }}>
        <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 4 }}>
          <h1 className="dk-h1" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <Heart size={24} color="#064E3B" aria-hidden="true" />
            {t('wishlistTitle')}
          </h1>
          <p className="dk-caption" style={{ margin: 0 }}>
            {wishlist ? `${wishlist.itemCount} ${t('savedItemsLabel')}` : t('wishlistEmptyBody')}
          </p>
        </div>

        {authError ? (
          <div role="alert" className="dk-card" style={{ padding: 16, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C' }}>
            {authError}
          </div>
        ) : null}

        {errorMessage ? (
          <div role="alert" className="dk-card" style={{ padding: 16, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C' }}>
            {errorMessage}
          </div>
        ) : null}

        {notice ? (
          <div role="status" className="dk-card" style={{ padding: 14, borderColor: '#A7F3D0', background: '#F0FDF4', color: '#065F46', fontWeight: 600, fontSize: 13 }}>
            {notice}
          </div>
        ) : null}

        {showAuthGate || (loading && user) ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
            <Skeleton height={200} />
            <Skeleton height={200} />
            <Skeleton height={200} />
          </div>
        ) : wishlist && wishlist.items.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
            {wishlist.items.map((item) => (
              <div key={item.id} className="dk-card" style={{ padding: 14, display: 'grid', gap: 10 }}>
                <div
                  style={{
                    height: 120,
                    borderRadius: 12,
                    background: '#F0FDF4',
                    border: '1px solid #A7F3D0',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <Package size={30} color="#064E3B" aria-hidden="true" />
                </div>
                <Link href={`/products/${item.productSlug}`} style={{ fontWeight: 700, color: '#0F172A', fontSize: 15 }}>
                  {item.name}
                </Link>
                <div className="dk-caption" style={{ margin: 0 }}>
                  {t('perSellerLabel')} {item.businessName}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontWeight: 800, color: '#064E3B' }}>
                    {item.currency} {item.retailPrice ?? item.wholesalePrice ?? '—'}
                  </span>
                  {item.inStock ? (
                    <span className="dk-badge dk-badge-verified">{t('inStock')}</span>
                  ) : (
                    <span className="dk-badge">{t('outOfStock')}</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="dk-btn dk-btn-primary dk-btn-sm"
                    disabled={pendingId === item.id || !item.inStock}
                    onClick={() => moveToCart(item)}
                  >
                    <ShoppingCart size={13} aria-hidden="true" />
                    {t('moveToCart')}
                  </button>
                  <button
                    type="button"
                    className="dk-btn dk-btn-secondary dk-btn-sm"
                    aria-label={`${t('removeFromWishlist')} ${item.name}`}
                    disabled={pendingId === item.id}
                    onClick={() => removeItem(item)}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                    {t('removeItem')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title={t('wishlistEmpty')} body={t('wishlistEmptyBody')} />
        )}
      </section>
    </main>
  );
}
