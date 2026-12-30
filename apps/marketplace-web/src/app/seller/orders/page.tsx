'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  MapPin,
  Package,
  ShieldAlert,
} from 'lucide-react';
import type { OrderDto, OrderStatus, OrderSummaryDto } from '@dukaamo/types';
import { SelectField, Sidebar, Skeleton } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import {
  buildSellerNav,
  DashboardAuthGate,
  DashboardHeaderBar,
} from '../../../components/dashboard-shell';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { ORDER_STATUS_KEY, orderStatusBadgeClass } from '../../../lib/order-status';
import { useRequireAuth } from '../../../lib/use-require-auth';

/** Seller-actionable target statuses with their button labels. */
const SELLER_ACTION_LABEL: Partial<Record<OrderStatus, Parameters<typeof translate>[1]>> = {
  CONFIRMED: 'markConfirmed',
  PROCESSING: 'markProcessing',
  READY_FOR_DELIVERY: 'markReadyForDelivery',
  SHIPPED: 'markShipped',
  DELIVERED: 'markDelivered',
  COMPLETED: 'markCompleted',
};

const SELLER_TARGETS: OrderStatus[] = [
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_DELIVERY',
  'SHIPPED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];

const FILTER_TABS: Array<{ value: '' | OrderStatus; label: string }> = [
  { value: '', label: 'All' },
  { value: 'PENDING_PAYMENT', label: 'Awaiting Payment' },
  { value: 'PAID', label: 'Paid' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'SHIPPED', label: 'Shipped' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function formatMoney(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 2,
  }).format(amount);
}

export default function SellerOrdersPage() {
  const { loading: authLoading, user, access, error: authError, signOut } = useRequireAuth();
  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<'' | OrderStatus>('');
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [targets, setTargets] = useState<Record<string, OrderStatus>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailsById, setDetailsById] = useState<Record<string, OrderDto>>({});
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canRead = hasPermission(access, 'orders.read');
  const canFulfill = hasPermission(access, 'orders.fulfill');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await marketplaceApi.listSellerOrders({ limit: 100 });
      setOrders(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load orders'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && hasPermission(access, 'orders.read')) {
      void loadOrders();
    }
  }, [user, access, loadOrders]);

  const toggleDetails = useCallback(
    async (orderId: string) => {
      if (expandedId === orderId) {
        setExpandedId(null);
        return;
      }
      setExpandedId(orderId);
      if (detailsById[orderId]) return;
      setLoadingDetailId(orderId);
      try {
        const detail = await marketplaceApi.getSellerOrder(orderId);
        setDetailsById((prev) => ({ ...prev, [orderId]: detail }));
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Could not load order details'));
      } finally {
        setLoadingDetailId(null);
      }
    },
    [detailsById, expandedId],
  );

  const transition = useCallback(
    async (order: OrderSummaryDto) => {
      const next = targets[order.id] ?? sellerTargets(order)[0];
      if (!next) return;
      setPendingId(order.id);
      setNotice(null);
      setErrorMessage(null);
      try {
        const noteText = notes[order.id]?.trim();
        const updated = await marketplaceApi.transitionSellerOrder(order.id, {
          status: next,
          ...(noteText ? { note: noteText } : {}),
        });
        setOrders((prev) => prev.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)));
        setDetailsById((prev) => ({ ...prev, [updated.id]: updated }));
        setNotes((prev) => ({ ...prev, [order.id]: '' }));
        setNotice(translate('en', 'orderStatusUpdated'));
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, 'Could not update the order'));
      } finally {
        setPendingId(null);
      }
    },
    [notes, targets],
  );

  const filteredOrders = useMemo(
    () => (statusFilter ? orders.filter((o) => o.status === statusFilter) : orders),
    [orders, statusFilter],
  );

  // Strict security gate: NEVER render seller orders UI before auth verification.
  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  const sidebarItems = buildSellerNav('/seller/orders', access);

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'sellerCenter')} items={sidebarItems} />
      <main className="dk-dash-main">
        <DashboardHeaderBar
          eyebrow="SELLER FULFILLMENT"
          title={translate('en', 'sellerOrdersTitle')}
          subtitle="Inspect received orders, delivery addresses, and advance orders through shipping and completion."
          user={user}
          roleLabel={access?.roles.join(', ') || user.accountType}
          onSignOut={signOut}
        />

        {errorMessage ? (
          <div role="alert" style={{ padding: 14, borderRadius: 14, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', fontSize: 13.5 }}>
            {errorMessage}
          </div>
        ) : null}

        {notice ? (
          <div role="status" style={{ padding: 14, borderRadius: 14, border: '1px solid #C9E5D8', background: '#EEF7F3', color: '#0E5A43', fontWeight: 600, fontSize: 13.5 }}>
            {notice}
          </div>
        ) : null}

        {!canRead ? (
          <div role="alert" className="dk-dash-card" style={{ borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} aria-hidden="true" />
            <span>You do not have permission to view seller orders (`orders.read`).</span>
          </div>
        ) : (
          <>
            <div className="dk-dash-status-tabs">
              {FILTER_TABS.map((tab) => {
                const count = tab.value
                  ? orders.filter((o) => o.status === tab.value).length
                  : orders.length;
                return (
                  <button
                    key={tab.value || 'all'}
                    type="button"
                    className="dk-dash-status-pill"
                    data-active={statusFilter === tab.value ? 'true' : 'false'}
                    onClick={() => setStatusFilter(tab.value)}
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>

            {loading ? (
              <div style={{ display: 'grid', gap: 12 }}>
                <Skeleton height={116} />
                <Skeleton height={116} />
              </div>
            ) : filteredOrders.length > 0 ? (
              <div style={{ display: 'grid', gap: 16 }}>
                {filteredOrders.map((order) => {
                  const actions = sellerTargets(order);
                  const selected = targets[order.id] ?? actions[0];
                  const expanded = expandedId === order.id;
                  const detail = detailsById[order.id];

                  return (
                    <article key={order.id} className="dk-dash-card" style={{ display: 'grid', gap: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                        <div style={{ display: 'grid', gap: 2 }}>
                          <span style={{ fontWeight: 800, color: '#10201B', fontSize: 15.5 }}>
                            {translate('en', 'orderNumberLabel')} {order.orderNumber}
                          </span>
                          <span style={{ fontSize: 12.5, color: '#5D6F68' }}>
                            {order.itemCount} {translate('en', 'orderItemsLabel')} ·{' '}
                            {translate('en', 'orderPlacedOn')} {new Date(order.placedAt).toLocaleString()}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                          <span className={orderStatusBadgeClass(order.status)}>
                            {translate('en', ORDER_STATUS_KEY[order.status])}
                          </span>
                          <strong style={{ fontSize: 17, color: '#0E5A43' }}>
                            {formatMoney(order.totalAmount, order.currency)}
                          </strong>
                          <button
                            type="button"
                            className="dk-pill-btn dk-pill-btn-outline"
                            style={{ padding: '6px 14px', fontSize: 12.5 }}
                            onClick={() => void toggleDetails(order.id)}
                          >
                            <span>{expanded ? 'Hide details' : 'View details'}</span>
                            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                          </button>
                        </div>
                      </div>

                      {expanded ? (
                        <div
                          style={{
                            borderTop: '1px solid #E5EFEA',
                            paddingTop: 14,
                            display: 'grid',
                            gap: 14,
                            background: '#F8FBFA',
                            margin: '0 -20px',
                            padding: '16px 20px',
                          }}
                        >
                          {loadingDetailId === order.id ? (
                            <Skeleton height={100} />
                          ) : detail ? (
                            <>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
                                <div>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#5D6F68', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                    Buyer & Delivery
                                  </div>
                                  <div style={{ fontSize: 13.5, fontWeight: 700, color: '#10201B', marginTop: 4 }}>
                                    {detail.buyerName || 'Customer'}
                                  </div>
                                  {detail.deliveryAddress ? (
                                    <div style={{ fontSize: 13, color: '#42564F', marginTop: 2, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                                      <MapPin size={14} color="#0E5A43" style={{ marginTop: 2, flexShrink: 0 }} />
                                      <span>
                                        {detail.deliveryAddress.recipientName} · {detail.deliveryAddress.phone}
                                        <br />
                                        {detail.deliveryAddress.streetAddress}
                                        {detail.deliveryAddress.district ? `, ${detail.deliveryAddress.district}` : ''} ·{' '}
                                        {detail.deliveryAddress.city}, {detail.deliveryAddress.region}
                                      </span>
                                    </div>
                                  ) : null}
                                  {detail.note ? (
                                    <div style={{ fontSize: 12.5, color: '#5D6F68', marginTop: 6 }}>
                                      <strong>Note:</strong> {detail.note}
                                    </div>
                                  ) : null}
                                </div>

                                <div>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#5D6F68', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                    Items ({detail.items.length})
                                  </div>
                                  <div style={{ display: 'grid', gap: 6, marginTop: 6 }}>
                                    {detail.items.map((item) => (
                                      <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13 }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#1C2E28' }}>
                                          <Package size={13} color="#0E5A43" />
                                          {item.productName}
                                          {item.variantName ? ` (${item.variantName})` : ''} × {item.quantity}
                                        </span>
                                        <strong style={{ color: '#0E5A43' }}>
                                          {formatMoney(item.lineTotal, item.currency)}
                                        </strong>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              {detail.events.length > 0 ? (
                                <div style={{ borderTop: '1px solid #E3EDE8', paddingTop: 10 }}>
                                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#5D6F68', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                                    Timeline
                                  </div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                    {detail.events.map((ev) => (
                                      <span
                                        key={ev.id}
                                        style={{
                                          padding: '4px 10px',
                                          borderRadius: 999,
                                          background: '#FFFFFF',
                                          border: '1px solid #DCE8E2',
                                          fontSize: 11.5,
                                          color: '#2C3E37',
                                        }}
                                      >
                                        <strong>{translate('en', ORDER_STATUS_KEY[ev.toStatus])}</strong> ·{' '}
                                        {new Date(ev.createdAt).toLocaleDateString()}
                                        {ev.note ? ` — ${ev.note}` : ''}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      ) : null}

                      {canFulfill && actions.length > 0 ? (
                        <div
                          style={{
                            display: 'flex',
                            gap: 10,
                            flexWrap: 'wrap',
                            alignItems: 'flex-end',
                            paddingTop: 10,
                            borderTop: '1px solid #E5EFEA',
                          }}
                        >
                          <div style={{ minWidth: 200 }}>
                            <SelectField
                              id={`status-${order.id}`}
                              label={translate('en', 'selectStatusLabel')}
                              value={selected}
                              onChange={(e) =>
                                setTargets((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value as OrderStatus,
                                }))
                              }
                            >
                              {actions.map((status) => (
                                <option key={status} value={status}>
                                  {translate('en', ORDER_STATUS_KEY[status])}
                                </option>
                              ))}
                            </SelectField>
                          </div>
                          <div style={{ flex: '1 1 200px', minWidth: 180 }}>
                            <label className="dk-field" htmlFor={`note-${order.id}`}>
                              <span className="dk-label">Fulfillment note (optional)</span>
                              <input
                                id={`note-${order.id}`}
                                className="dk-input"
                                placeholder="e.g. Dispatched with courier"
                                value={notes[order.id] ?? ''}
                                onChange={(e) =>
                                  setNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                                }
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            className="dk-pill-btn dk-pill-btn-primary"
                            style={{ minHeight: 44, padding: '0 20px', fontSize: 13.5 }}
                            disabled={pendingId === order.id}
                            onClick={() => void transition(order)}
                          >
                            {pendingId === order.id
                              ? 'Updating…'
                              : selected && SELLER_ACTION_LABEL[selected]
                                ? translate('en', SELLER_ACTION_LABEL[selected]!)
                                : translate('en', 'fulfillAction')}
                          </button>
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="dk-dash-card" style={{ padding: 36, display: 'grid', gap: 8, justifyItems: 'center' }}>
                <ClipboardList size={32} color="#0E5A43" aria-hidden="true" />
                <p style={{ margin: 0, fontWeight: 700, fontSize: 15, color: '#10201B' }}>
                  {translate('en', 'sellerOrdersEmpty')}
                </p>
                <p style={{ margin: 0, fontSize: 13, color: '#5D6F68' }}>
                  {statusFilter
                    ? 'Try switching to All to see every order.'
                    : 'Orders placed by buyers for your store will appear here.'}
                </p>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

/** Seller-reachable targets intersect the backend allowed transitions. */
function sellerTargets(order: OrderSummaryDto): OrderStatus[] {
  return order.allowedTransitions.filter((status) => SELLER_TARGETS.includes(status));
}
