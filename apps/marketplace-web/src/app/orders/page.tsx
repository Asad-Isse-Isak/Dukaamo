'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Package } from 'lucide-react';
import type { OrderSummaryDto } from '@dukaamo/types';
import { EmptyState, Skeleton } from '@dukaamo/ui';
import { translate, type Locale } from '@dukaamo/shared';
import { useRequireAuth } from '../../lib/use-require-auth';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';
import { ORDER_STATUS_KEY, orderStatusBadgeClass } from '../../lib/order-status';
import { DashboardAuthGate } from '../../components/dashboard-shell';

export default function OrdersPage() {
  const { loading: authLoading, user, error: authError } = useRequireAuth();
  const [locale] = useState<Locale>('en');
  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await marketplaceApi.listMyOrders({ limit: 50 });
      setOrders(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, translate('en', 'ordersLoadError')));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadOrders();
  }, [user, loadOrders]);

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  const showAuthGate = false;

  return (
    <main style={{ minHeight: '70vh', background: '#F5F9F7' }}>
      <section style={{ maxWidth: 1120, margin: '0 auto', padding: '28px 24px 48px', display: 'grid', gap: 20 }}>
        <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 4 }}>
          <h1 className="dk-h1" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
            <ClipboardList size={24} color="#064E3B" aria-hidden="true" />
            {t('ordersTitle')}
          </h1>
          <p className="dk-caption" style={{ margin: 0 }}>
            Track every order from payment through delivery.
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
            <Skeleton height={110} />
            <Skeleton height={110} />
          </div>
        ) : orders.length > 0 ? (
          <div style={{ display: 'grid', gap: 14 }}>
            {orders.map((order) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="dk-card"
                style={{ padding: 18, display: 'grid', gap: 10, textDecoration: 'none' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontWeight: 800, color: '#0F172A', fontSize: 15 }}>
                    {t('orderNumberLabel')} {order.orderNumber}
                  </span>
                  <span className={orderStatusBadgeClass(order.status)}>{t(ORDER_STATUS_KEY[order.status])}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#475569' }}>
                    <Package size={15} color="#064E3B" aria-hidden="true" />
                    {order.businessName} · {order.itemCount} {t('orderItemsLabel')}
                  </span>
                  <strong style={{ color: '#064E3B' }}>
                    {order.currency} {order.totalAmount.toFixed(2)}
                  </strong>
                </div>
                <span className="dk-caption" style={{ margin: 0 }}>
                  {t('orderPlacedOn')} {new Date(order.placedAt).toLocaleDateString()}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title={t('ordersEmpty')} body={t('ordersEmptyBody')} />
        )}
      </section>
    </main>
  );
}
