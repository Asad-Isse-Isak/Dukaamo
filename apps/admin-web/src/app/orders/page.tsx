'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  Package,
  ShieldAlert,
  ShoppingBag,
  Store,
} from 'lucide-react';
import type { AccessControlSummary, OrderDto, OrderStatus, OrderSummaryDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { buildAdminNav } from '../../components/admin-nav';
import { ORDER_STATUS_KEY, orderStatusBadgeClass } from '../../lib/order-status';

const ALL_STATUSES: OrderStatus[] = [
  'PENDING_PAYMENT',
  'PAYMENT_PROCESSING',
  'PAID',
  'CONFIRMED',
  'PROCESSING',
  'READY_FOR_DELIVERY',
  'SHIPPED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLATION_REQUESTED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
  'DISPUTED',
];

function formatMoney(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function AdminOrdersPage() {
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('');
  const [selectedOrder, setSelectedOrder] = useState<OrderDto | null>(null);
  const [transitionTarget, setTransitionTarget] = useState<Record<string, OrderStatus | ''>>({});
  const [transitionNotes, setTransitionNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    let accessRes: AccessControlSummary;
    try {
      accessRes = await adminApi.getMyAccess();
      setAccess(accessRes);
    } catch {
      setAccess(null);
      setOrders([]);
      setLoading(false);
      return;
    }
    if (hasPermission(accessRes, 'orders.read')) {
      try {
        const list = await adminApi.listAdminOrders({
          limit: 50,
          ...(statusFilter ? { status: statusFilter } : {}),
        });
        setOrders(list.items);
      } catch (err) {
        setErrorMessage(extractAdminError(err, 'Failed to load platform orders'));
      }
    }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function handleViewOrder(orderId: string) {
    setErrorMessage(null);
    try {
      setSelectedOrder(await adminApi.getAdminOrder(orderId));
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to load order details'));
    }
  }

  async function handleTransition(order: OrderSummaryDto) {
    const target = transitionTarget[order.id];
    if (!target) {
      setErrorMessage('Select the next status before applying an intervention.');
      return;
    }
    setErrorMessage(null);
    setNotice(null);
    const note = transitionNotes[order.id]?.trim() || undefined;
    try {
      const updated = await adminApi.transitionAdminOrder(order.id, { status: target, note });
      setNotice(`${updated.orderNumber} moved to ${updated.status}.`);
      if (selectedOrder?.id === order.id) setSelectedOrder(updated);
      await loadOrders();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to apply the order status change'));
    }
  }

  const sidebarItems = buildAdminNav('/orders', access);

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={sidebarItems} />
      <main
        style={{
          flex: 1,
          padding: 'clamp(20px, 3vw, 32px)',
          display: 'grid',
          gap: 24,
          alignContent: 'start',
        }}
      >
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>
              {translate('en', 'ordersTitle')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              Monitor the order lifecycle and apply audited interventions (`orders.read` /{' '}
              <code>orders.manage_all</code>).
            </p>
          </div>
          <VerifiedBadge label="Order Operations" />
        </header>

        {notice ? (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              color: '#065F46',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {notice}
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#B91C1C',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        {loading ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="40%" />
            <Skeleton height={90} />
          </div>
        ) : !access ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <div className="dk-h3" style={{ margin: 0 }}>
              Admin Sign-In Required
            </div>
            <Link
              href="/login"
              className="dk-btn dk-btn-primary dk-btn-sm"
              style={{ width: 'fit-content' }}
            >
              {translate('en', 'adminPortalLogin')}
            </Link>
          </div>
        ) : !hasPermission(access, 'orders.read') ? (
          <div
            className="dk-card"
            style={{
              padding: 24,
              display: 'grid',
              gap: 12,
              borderColor: '#FECACA',
              background: '#FEF2F2',
            }}
          >
            <div
              className="dk-h3"
              style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <ShieldAlert size={18} aria-hidden="true" />
              {translate('en', 'accessDeniedTitle')}
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {translate('en', 'accessDeniedBody')} Required permission: <code>orders.read</code>.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ maxWidth: 260 }}>
              <SelectField
                id="order-status-filter"
                label={translate('en', 'orderStatusLabel')}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as OrderStatus | '')}
              >
                <option value="">All statuses</option>
                {ALL_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {translate('en', ORDER_STATUS_KEY[status])}
                  </option>
                ))}
              </SelectField>
            </div>

            {orders.length === 0 ? (
              <div className="dk-card" style={{ padding: 24 }}>
                <p className="dk-caption" style={{ margin: 0 }}>
                  {translate('en', 'ordersEmptyBody')}
                </p>
              </div>
            ) : (
              orders.map((order) => {
                const canManage = hasPermission(access, 'orders.manage_all');
                return (
                  <div
                    key={order.id}
                    className="dk-card"
                    style={{ padding: 20, display: 'grid', gap: 12 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div className="dk-h3" style={{ margin: 0 }}>
                          {order.orderNumber}
                        </div>
                        <div className="dk-caption">
                          {order.businessName} · {order.itemCount}{' '}
                          {translate('en', 'orderItemsLabel')} · {order.placedAt.slice(0, 10)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className={orderStatusBadgeClass(order.status)}>
                          {translate('en', ORDER_STATUS_KEY[order.status])}
                        </span>
                        <strong style={{ color: '#064E3B', fontSize: 14 }}>
                          {formatMoney(order.totalAmount, order.currency)}
                        </strong>
                      </div>
                    </div>

                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          void handleViewOrder(order.id);
                        }}
                      >
                        <ClipboardList size={13} aria-hidden="true" />
                        {selectedOrder?.id === order.id ? 'Refresh details' : 'View details'}
                      </Button>
                    </div>

                    {selectedOrder?.id === order.id ? (
                      <div className="dk-card" style={{ padding: 14, display: 'grid', gap: 8 }}>
                        <div>
                          <strong>Buyer:</strong>{' '}
                          <span className="dk-caption">{selectedOrder.buyerName}</span>
                        </div>
                        {selectedOrder.deliveryAddress ? (
                          <span className="dk-caption">
                            {selectedOrder.deliveryAddress.recipientName} ·{' '}
                            {selectedOrder.deliveryAddress.phone} ·{' '}
                            {selectedOrder.deliveryAddress.streetAddress}
                            {selectedOrder.deliveryAddress.district
                              ? `, ${selectedOrder.deliveryAddress.district}`
                              : ''}{' '}
                            · {selectedOrder.deliveryAddress.city},{' '}
                            {selectedOrder.deliveryAddress.region}
                          </span>
                        ) : null}
                        {selectedOrder.note ? (
                          <span className="dk-caption">
                            {translate('en', 'orderNoteLabel')}: {selectedOrder.note}
                          </span>
                        ) : null}
                        <div style={{ display: 'grid', gap: 4 }}>
                          {selectedOrder.items.map((item) => (
                            <div
                              key={item.id}
                              style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}
                            >
                              <span>
                                {item.productName}
                                {item.variantName ? ` · ${item.variantName}` : ''} × {item.quantity}
                              </span>
                              <span style={{ fontWeight: 700 }}>
                                {formatMoney(item.lineTotal, order.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <span className="dk-caption">
                          {translate('en', 'orderTimelineLabel')}:{' '}
                          {selectedOrder.events
                            .map((event) => `${event.toStatus} (${event.actorRole})`)
                            .join(' · ') || '—'}
                        </span>
                      </div>
                    ) : null}

                    {canManage ? (
                      <div
                        style={{
                          display: 'grid',
                          gap: 10,
                          borderTop: '1px solid #E2E8F0',
                          paddingTop: 12,
                        }}
                      >
                        <SelectField
                          id={`transition-${order.id}`}
                          label={translate('en', 'selectStatusLabel')}
                          value={transitionTarget[order.id] ?? ''}
                          onChange={(e) =>
                            setTransitionTarget((prev) => ({
                              ...prev,
                              [order.id]: e.target.value as OrderStatus | '',
                            }))
                          }
                        >
                          <option value="">Select next status</option>
                          {order.allowedTransitions.map((status) => (
                            <option key={status} value={status}>
                              {translate('en', ORDER_STATUS_KEY[status])}
                            </option>
                          ))}
                        </SelectField>
                        <TextField
                          id={`transition-note-${order.id}`}
                          label={translate('en', 'orderNoteLabel')}
                          value={transitionNotes[order.id] ?? ''}
                          onChange={(e) =>
                            setTransitionNotes((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="Audit note for this intervention"
                        />
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={!transitionTarget[order.id]}
                            onClick={() => void handleTransition(order)}
                          >
                            {translate('en', 'fulfillAction')}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
}
