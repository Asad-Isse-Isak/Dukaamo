'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Minus, Package, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import type { CartDto, CartItemDto, CartItemIssue } from '@dukaamo/types';
import { EmptyState, Skeleton } from '@dukaamo/ui';
import { translate, type Locale } from '@dukaamo/shared';
import { useRequireAuth } from '../../lib/use-require-auth';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';
import { DashboardAuthGate } from '../../components/dashboard-shell';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';

const ISSUE_LABEL_KEYS: Record<CartItemIssue, Parameters<typeof translate>[1]> = {
  PRODUCT_UNAVAILABLE: 'itemUnavailable',
  CHANNEL_NOT_SUPPORTED: 'issueChannelNotSupported',
  MOQ_NOT_MET: 'issueMoqNotMet',
  INSUFFICIENT_STOCK: 'issueInsufficientStock',
  PRICE_NOT_AVAILABLE: 'issuePriceNotAvailable',
};

export default function CartPage() {
  const { loading: authLoading, user, error: authError } = useRequireAuth();
  const { refreshCartCount } = useMarketplaceChrome();
  const [locale] = useState<Locale>('en');
  const [cart, setCart] = useState<CartDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadCart = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      setCart(await marketplaceApi.getCart());
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load your cart'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadCart();
  }, [user, loadCart]);

  const updateQuantity = useCallback(
    async (item: CartItemDto, quantity: number) => {
      if (quantity < 1) return;
      setPendingItemId(item.id);
      setErrorMessage(null);
      try {
        setCart(await marketplaceApi.updateCartItem(item.id, { quantity }));
        void refreshCartCount();
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Could not update the item quantity'));
      } finally {
        setPendingItemId(null);
      }
    },
    [refreshCartCount],
  );

  const removeItem = useCallback(async (item: CartItemDto) => {
    setPendingItemId(item.id);
    setErrorMessage(null);
    try {
      setCart(await marketplaceApi.removeCartItem(item.id));
      void refreshCartCount();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Could not remove the item'));
    } finally {
      setPendingItemId(null);
    }
  }, [refreshCartCount]);

  const clearCart = useCallback(async () => {
    setClearing(true);
    setErrorMessage(null);
    try {
      setCart(await marketplaceApi.clearCart());
      void refreshCartCount();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Could not clear your cart'));
    } finally {
      setClearing(false);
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
            <ShoppingBag size={24} color="#064E3B" aria-hidden="true" />
            {t('cartTitle')}
          </h1>
          <p className="dk-caption" style={{ margin: 0 }}>
            Prices, bulk discounts, minimum order quantities and stock are always calculated on the
            server.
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

        {showAuthGate || (loading && user) ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <Skeleton height={96} />
            <Skeleton height={96} />
          </div>
        ) : cart && cart.groups.length > 0 ? (
          <div style={{ display: 'grid', gap: 16 }}>
            {cart.hasIssues ? (
              <div
                className="dk-card"
                style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 8, borderColor: '#FCD34D', background: '#FFFBEB', color: '#B45309' }}
              >
                <AlertTriangle size={16} aria-hidden="true" />
                <span style={{ fontWeight: 600, fontSize: 13 }}>{t('cartHasIssues')}</span>
              </div>
            ) : null}

            {cart.groups.map((group) => (
              <div key={group.businessId} className="dk-card" style={{ padding: 16, display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    <span className="dk-caption" style={{ marginRight: 6 }}>{t('perSellerLabel')}</span>
                    <Link href={`/shops/${group.businessId}`} style={{ color: '#064E3B' }}>
                      {group.businessName}
                    </Link>
                  </div>
                  <span style={{ fontWeight: 800, color: '#064E3B' }}>
                    {cart.currency} {group.subtotal.toFixed(2)}
                  </span>
                </div>

                <div style={{ display: 'grid', gap: 10 }}>
                  {group.items.map((item) => (
                    <div key={item.id} className="dk-cart-item-row">
                      <div
                        style={{
                          width: 56,
                          height: 56,
                          borderRadius: 12,
                          background: '#F0FDF4',
                          border: '1px solid #A7F3D0',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        <Package size={22} color="#064E3B" aria-hidden="true" />
                      </div>

                      <div style={{ display: 'grid', gap: 4 }}>
                        <Link href={`/products/${item.productSlug}`} style={{ fontWeight: 700, color: '#0F172A', fontSize: 14 }}>
                          {item.name}
                        </Link>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span className="dk-badge dk-badge-wholesale">{t(item.channel === 'wholesale' ? 'wholesale' : 'retail')}</span>
                          <span className="dk-caption">
                            {cart.currency} {item.unitPrice.toFixed(2)}
                          </span>
                          {item.bulkDiscountPercent > 0 ? (
                            <span className="dk-badge dk-badge-verified">-{item.bulkDiscountPercent}%</span>
                          ) : null}
                          {item.channel === 'wholesale' && item.minOrderQty > 1 ? (
                            <span className="dk-caption">min {item.minOrderQty}</span>
                          ) : null}
                        </div>
                        {item.issue ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#B45309', fontSize: 12, fontWeight: 600 }}>
                            <AlertTriangle size={12} aria-hidden="true" />
                            {t(ISSUE_LABEL_KEYS[item.issue])}
                          </span>
                        ) : null}
                      </div>

                      <div className="dk-cart-item-controls">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <button
                            type="button"
                            className="dk-btn dk-btn-secondary dk-btn-sm"
                            aria-label={`${t('updateQuantity')} ${item.name}`}
                            disabled={pendingItemId === item.id || item.quantity <= 1}
                            onClick={() => updateQuantity(item, item.quantity - 1)}
                          >
                            <Minus size={13} aria-hidden="true" />
                          </button>
                          <span style={{ minWidth: 34, textAlign: 'center', fontWeight: 700 }}>{item.quantity}</span>
                          <button
                            type="button"
                            className="dk-btn dk-btn-secondary dk-btn-sm"
                            aria-label={`${t('updateQuantity')} ${item.name}`}
                            disabled={pendingItemId === item.id}
                            onClick={() => updateQuantity(item, item.quantity + 1)}
                          >
                            <Plus size={13} aria-hidden="true" />
                          </button>
                        </div>
                        <div style={{ minWidth: 84, textAlign: 'right', fontWeight: 800, color: '#064E3B' }}>
                          {cart.currency} {item.subtotal.toFixed(2)}
                        </div>
                        <button
                          type="button"
                          className="dk-btn dk-btn-secondary dk-btn-sm"
                          aria-label={`${t('removeItem')} ${item.name}`}
                          disabled={pendingItemId === item.id}
                          onClick={() => removeItem(item)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          {t('removeItem')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span className="dk-h3" style={{ margin: 0 }}>{t('cartTotalLabel')}</span>
                <strong style={{ fontSize: 22, color: '#064E3B' }}>
                  {cart.currency} {cart.subtotal.toFixed(2)}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {!cart.hasIssues ? (
                  <Link href="/checkout" className="dk-btn dk-btn-primary dk-btn-sm">
                    {t('checkoutLabel')}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="dk-btn dk-btn-primary dk-btn-sm"
                    disabled
                    title={t('cartHasIssues')}
                  >
                    {t('checkoutLabel')}
                  </button>
                )}
                <Link href="/products" className="dk-btn dk-btn-secondary dk-btn-sm">
                  {t('continueShopping')}
                </Link>
                <Link href="/orders" className="dk-btn dk-btn-secondary dk-btn-sm">
                  {t('ordersTitle')}
                </Link>
                <button
                  type="button"
                  className="dk-btn dk-btn-secondary dk-btn-sm"
                  disabled={clearing}
                  onClick={clearCart}
                >
                  <Trash2 size={13} aria-hidden="true" />
                  {t('clearCart')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <EmptyState title={t('cartEmpty')} body={t('cartEmptyBody')} />
        )}
      </section>
    </main>
  );
}
