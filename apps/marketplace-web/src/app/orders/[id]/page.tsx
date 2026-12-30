'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, CreditCard, MapPin, Package, ShieldCheck, Truck } from 'lucide-react';
import type { OrderDto, PaymentDto, PublicPaymentConfigDto } from '@dukaamo/types';
import { EmptyState, Skeleton } from '@dukaamo/ui';
import { translate, type Locale } from '@dukaamo/shared';
import { DukaamoApiError } from '@dukaamo/api-client';
import { useRequireAuth } from '../../../lib/use-require-auth';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { ORDER_STATUS_KEY, orderStatusBadgeClass } from '../../../lib/order-status';
import { DashboardAuthGate } from '../../../components/dashboard-shell';
import {
  ESCROW_STATUS_KEY,
  PAYMENT_STATUS_KEY,
  paymentStatusBadgeClass,
} from '../../../lib/payment-status';

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = typeof params?.id === 'string' ? params.id : '';
  const { loading: authLoading, user, error: authError } = useRequireAuth();
  const [locale] = useState<Locale>('en');
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PublicPaymentConfigDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [paying, setPaying] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [payerNumber, setPayerNumber] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadPayment = useCallback(async () => {
    if (!orderId) return;
    try {
      setPayment(await marketplaceApi.getOrderPayment(orderId));
    } catch (error) {
      // A missing payment is expected before the buyer initiates one.
      if (error instanceof DukaamoApiError && error.status === 404) {
        setPayment(null);
        return;
      }
      setErrorMessage(extractErrorMessage(error, translate('en', 'paymentsLoadError')));
    }
  }, [orderId]);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [orderRes, cfgRes] = await Promise.all([
        marketplaceApi.getMyOrder(orderId),
        marketplaceApi.getPublicPaymentConfig().catch(() => null),
      ]);
      setOrder(orderRes);
      if (cfgRes) setPaymentConfig(cfgRes);
      await loadPayment();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, translate('en', 'ordersLoadError')));
    } finally {
      setLoading(false);
    }
  }, [orderId, loadPayment]);

  useEffect(() => {
    if (!user) return;
    void loadOrder();
  }, [user, loadOrder]);

  const cancelOrder = useCallback(async () => {
    setPending(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const updated = await marketplaceApi.cancelMyOrder(orderId, {});
      setOrder(updated);
      setNotice(translate('en', 'cancelOrderSuccess'));
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, translate('en', 'ordersLoadError')));
    } finally {
      setPending(false);
    }
  }, [orderId]);

  const confirmDelivery = useCallback(async () => {
    setPending(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const updated = await marketplaceApi.confirmOrderDelivery(orderId);
      setOrder(updated);
      setNotice(translate('en', 'orderStatusUpdated'));
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, translate('en', 'ordersLoadError')));
    } finally {
      setPending(false);
    }
  }, [orderId]);

  const payNow = useCallback(async () => {
    setPaying(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const result = await marketplaceApi.initiateOrderPayment(orderId, {
        provider: 'WAAFIPAY',
        ...(payerNumber.trim() ? { payerNumber: payerNumber.trim() } : {}),
      });
      setPayment(result);
      setNotice(
        result.status === 'SUCCEEDED'
          ? translate('en', 'paymentInitiated')
          : translate('en', 'paymentPendingNotice'),
      );
      await loadOrder();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, translate('en', 'paymentInitiateError')));
    } finally {
      setPaying(false);
    }
  }, [orderId, payerNumber, loadOrder]);

  const confirmSandbox = useCallback(
    async (outcome: 'SUCCEEDED' | 'FAILED' | 'CANCELLED') => {
      setSandboxBusy(true);
      setNotice(null);
      setErrorMessage(null);
      try {
        const result = await marketplaceApi.sandboxConfirmOrderPayment(orderId, { outcome });
        setPayment(result);
        setNotice(
          outcome === 'SUCCEEDED'
            ? 'Sandbox payment approved! Escrow hold created and order marked PAID.'
            : outcome === 'FAILED'
              ? 'Sandbox payment declined. You can retry payment anytime.'
              : 'Sandbox payment cancelled.',
        );
        await loadOrder();
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, translate('en', 'paymentInitiateError')));
      } finally {
        setSandboxBusy(false);
      }
    },
    [orderId, loadOrder],
  );

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  const showAuthGate = false;
  const canCancel = order
    ? order.allowedTransitions.includes('CANCELLED') ||
      order.allowedTransitions.includes('CANCELLATION_REQUESTED')
    : false;
  const canConfirm = order ? order.status === 'SHIPPED' || order.status === 'DELIVERED' : false;
  const paymentSettled = payment?.status === 'SUCCEEDED';
  const canPay = order
    ? !paymentSettled &&
      (order.status === 'PENDING_PAYMENT' || order.status === 'PAYMENT_PROCESSING')
    : false;
  const canSandboxConfirm = Boolean(
    payment &&
      payment.status === 'PENDING' &&
      paymentConfig?.waafipay.mode === 'sandbox' &&
      paymentConfig?.waafipay.sandboxSimulationEnabled,
  );

  return (
    <main style={{ minHeight: '70vh', background: '#F5F9F7' }}>
      <section style={{ maxWidth: 960, margin: '0 auto', padding: '28px 24px 48px', display: 'grid', gap: 18 }}>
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
          <div style={{ display: 'grid', gap: 12 }}>
            <Skeleton height={120} />
            <Skeleton height={220} />
          </div>
        ) : order ? (
          <>
            <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <h1 className="dk-h1" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
                  <ClipboardList size={24} color="#064E3B" aria-hidden="true" />
                  {t('orderDetailTitle')}
                </h1>
                <span className={orderStatusBadgeClass(order.status)}>{t(ORDER_STATUS_KEY[order.status])}</span>
              </div>
              <div style={{ display: 'grid', gap: 4 }}>
                <span className="dk-caption" style={{ margin: 0 }}>
                  {t('orderNumberLabel')} <strong style={{ color: '#0F172A' }}>{order.orderNumber}</strong>
                </span>
                <span className="dk-caption" style={{ margin: 0 }}>
                  {t('orderSellerLabel')} {order.businessName} · {t('orderPlacedOn')}{' '}
                  {new Date(order.placedAt).toLocaleString()}
                </span>
              </div>

              {canCancel || canConfirm ? (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', paddingTop: 6 }}>
                  {canConfirm ? (
                    <button
                      type="button"
                      className="dk-btn dk-btn-primary dk-btn-sm"
                      disabled={pending}
                      onClick={confirmDelivery}
                    >
                      <Truck size={14} aria-hidden="true" />
                      {t('orderConfirmDelivery')}
                    </button>
                  ) : null}
                  {canCancel ? (
                    <button
                      type="button"
                      className="dk-btn dk-btn-secondary dk-btn-sm"
                      disabled={pending}
                      onClick={cancelOrder}
                    >
                      {t('orderCancelLabel')}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CreditCard size={18} color="#064E3B" aria-hidden="true" />
                  {t('paymentTitle')}
                  {paymentConfig?.waafipay.mode === 'sandbox' ? (
                    <span
                      className="dk-badge"
                      style={{
                        background: '#FEF3C7',
                        color: '#92400E',
                        border: '1px solid #FDE68A',
                        fontWeight: 700,
                      }}
                    >
                      Sandbox
                    </span>
                  ) : null}
                </h2>
                {payment ? (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className={paymentStatusBadgeClass(payment.status)}>
                      {t(PAYMENT_STATUS_KEY[payment.status])}
                    </span>
                    <span className="dk-badge dk-badge-wholesale">
                      {t('escrowStatusLabel')}: {t(ESCROW_STATUS_KEY[payment.escrowStatus])}
                    </span>
                  </div>
                ) : null}
              </div>

              {payment ? (
                <div style={{ display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#475569' }}>
                    <span>{t('paymentAmountLabel')}</span>
                    <strong style={{ color: '#0F172A' }}>
                      {payment.currency} {payment.amount.toFixed(2)}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#475569' }}>
                    <span>{t('paymentProviderLabel')}</span>
                    <span>{t('paymentProviderWaafipay')}</span>
                  </div>
                  {payment.providerReference ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#475569' }}>
                      <span>{t('paymentReferenceLabel')}</span>
                      <span>{payment.providerReference}</span>
                    </div>
                  ) : null}
                  {payment.refundedAmount > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#B45309' }}>
                      <span>{t('refundAmountLabel')}</span>
                      <span>
                        {payment.currency} {payment.refundedAmount.toFixed(2)}
                      </span>
                    </div>
                  ) : null}
                  {payment.failureReason ? (
                    <span className="dk-caption" style={{ margin: 0, color: '#B91C1C' }}>
                      {payment.failureReason}
                    </span>
                  ) : null}
                  {payment.escrowStatus === 'HELD' ? (
                    <span
                      className="dk-caption"
                      style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, color: '#065F46' }}
                    >
                      <ShieldCheck size={14} aria-hidden="true" />
                      {t('escrowNotice')}
                    </span>
                  ) : null}
                </div>
              ) : (
                <span className="dk-caption" style={{ margin: 0 }}>
                  {t('paymentNone')}
                </span>
              )}

              {canSandboxConfirm ? (
                <div
                  style={{
                    display: 'grid',
                    gap: 10,
                    padding: 14,
                    borderRadius: 12,
                    background: '#FFFBEB',
                    border: '1px solid #FDE68A',
                  }}
                >
                  <strong style={{ fontSize: 13.5, color: '#92400E' }}>
                    WaafiPay Sandbox — Test Confirmation
                  </strong>
                  <span style={{ fontSize: 12.5, color: '#78350F' }}>
                    Simulate the mobile-money approval prompt to verify Order → Payment → Escrow →
                    Ledger end-to-end.
                  </span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="dk-btn dk-btn-primary dk-btn-sm"
                      disabled={sandboxBusy}
                      onClick={() => void confirmSandbox('SUCCEEDED')}
                    >
                      {sandboxBusy ? 'Processing…' : 'Approve Payment (Sandbox)'}
                    </button>
                    <button
                      type="button"
                      className="dk-btn dk-btn-secondary dk-btn-sm"
                      disabled={sandboxBusy}
                      onClick={() => void confirmSandbox('FAILED')}
                    >
                      Simulate Decline
                    </button>
                    <button
                      type="button"
                      className="dk-btn dk-btn-secondary dk-btn-sm"
                      disabled={sandboxBusy}
                      onClick={() => void confirmSandbox('CANCELLED')}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : null}

              {canPay ? (
                <div style={{ display: 'grid', gap: 10, borderTop: '1px solid #E2E8F0', paddingTop: 12 }}>
                  <label className="dk-caption" style={{ margin: 0, display: 'grid', gap: 4 }}>
                    {t('paymentMethodLabel')} · {t('paymentProviderWaafipay')}
                  </label>
                  <input
                    className="dk-input"
                    inputMode="tel"
                    placeholder="+252 6X XXX XXXX"
                    value={payerNumber}
                    onChange={(e) => setPayerNumber(e.target.value)}
                  />
                  <button
                    type="button"
                    className="dk-btn dk-btn-primary dk-btn-sm"
                    style={{ width: 'fit-content' }}
                    disabled={paying}
                    onClick={payNow}
                  >
                    <CreditCard size={14} aria-hidden="true" />
                    {paying ? t('paymentWaitProvider') : t('payNow')}
                  </button>
                </div>
              ) : null}
            </div>

            <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Package size={18} color="#064E3B" aria-hidden="true" />
                {t('orderItemsLabel')}
              </h2>
              <div style={{ display: 'grid', gap: 10 }}>
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      alignItems: 'center',
                      paddingTop: 10,
                      borderTop: '1px solid #E2E8F0',
                    }}
                  >
                    <div style={{ display: 'grid', gap: 2 }}>
                      <Link href={`/products/${item.productSlug}`} style={{ fontWeight: 700, color: '#0F172A', fontSize: 14 }}>
                        {item.productName}
                        {item.variantName ? ` · ${item.variantName}` : ''}
                      </Link>
                      <span className="dk-caption" style={{ margin: 0 }}>
                        {t('orderItemsLabel')} {item.quantity} × {order.currency} {item.unitPrice.toFixed(2)}
                        {item.bulkDiscountPercent > 0 ? ` (-${item.bulkDiscountPercent}%)` : ''}
                      </span>
                    </div>
                    <strong style={{ color: '#064E3B' }}>
                      {order.currency} {item.lineTotal.toFixed(2)}
                    </strong>
                  </div>
                ))}
              </div>
              <div style={{ display: 'grid', gap: 6, paddingTop: 10, borderTop: '1px solid #E2E8F0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#475569' }}>
                  <span>{t('orderSubtotalLabel')}</span>
                  <span>{order.currency} {order.subtotal.toFixed(2)}</span>
                </div>
                {order.discountTotal > 0 ? (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#B45309' }}>
                    <span>{t('orderDiscountLabel')}</span>
                    <span>-{order.currency} {order.discountTotal.toFixed(2)}</span>
                  </div>
                ) : null}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span className="dk-h3" style={{ margin: 0 }}>{t('orderTotalLabel')}</span>
                  <strong style={{ fontSize: 22, color: '#064E3B' }}>
                    {order.currency} {order.totalAmount.toFixed(2)}
                  </strong>
                </div>
              </div>
            </div>

            {order.deliveryAddress ? (
              <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 8 }}>
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <MapPin size={18} color="#064E3B" aria-hidden="true" />
                  {t('orderDeliveryLabel')}
                </h2>
                <div style={{ fontSize: 13, color: '#334155' }}>
                  {order.deliveryAddress.recipientName} · {order.deliveryAddress.phone}
                </div>
                <div style={{ fontSize: 13, color: '#475569' }}>
                  {order.deliveryAddress.streetAddress}
                  {order.deliveryAddress.district ? `, ${order.deliveryAddress.district}` : ''} ·{' '}
                  {order.deliveryAddress.city}, {order.deliveryAddress.region}
                </div>
              </div>
            ) : null}

            {order.note ? (
              <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 6 }}>
                <h2 className="dk-h3" style={{ margin: 0 }}>{t('orderNoteLabel')}</h2>
                <p className="dk-body" style={{ margin: 0, color: '#334155' }}>{order.note}</p>
              </div>
            ) : null}

            <div className="dk-card" style={{ padding: 20, display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0 }}>{t('orderTimelineLabel')}</h2>
              <ol style={{ display: 'grid', gap: 12, margin: 0, padding: 0, listStyle: 'none' }}>
                {order.events.map((event) => (
                  <li key={event.id} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 12 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        background: '#10B981',
                        marginTop: 5,
                      }}
                    />
                    <div style={{ display: 'grid', gap: 2 }}>
                      <span style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>
                        {t(ORDER_STATUS_KEY[event.toStatus])}
                      </span>
                      <span className="dk-caption" style={{ margin: 0 }}>
                        {new Date(event.createdAt).toLocaleString()} · {event.actorRole}
                        {event.note ? ` · ${event.note}` : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </>
        ) : (
          <EmptyState title={t('ordersEmpty')} body={t('ordersEmptyBody')} />
        )}
      </section>
    </main>
  );
}
