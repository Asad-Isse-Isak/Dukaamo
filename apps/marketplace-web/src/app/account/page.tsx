'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  CreditCard,
  FileText,
  Heart,
  Lock,
  MapPin,
  Package,
  ShoppingBag,
  Store,
  User,
} from 'lucide-react';
import type {
  AddressDto,
  CartDto,
  OrderSummaryDto,
  RfqRequestDto,
  WishlistDto,
} from '@dukaamo/types';
import { KpiCard, Sidebar, Skeleton } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import {
  buildBuyerNav,
  DashboardAuthGate,
  DashboardHeaderBar,
} from '../../components/dashboard-shell';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';
import { ORDER_STATUS_KEY, orderStatusBadgeClass } from '../../lib/order-status';
import { useRequireAuth } from '../../lib/use-require-auth';

function formatMoney(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    maximumFractionDigits: 2,
  }).format(amount);
}

export default function BuyerDashboardPage() {
  const { loading: authLoading, user, access, error: authError, signOut } = useRequireAuth();

  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [cart, setCart] = useState<CartDto | null>(null);
  const [wishlist, setWishlist] = useState<WishlistDto | null>(null);
  const [rfqs, setRfqs] = useState<RfqRequestDto[]>([]);
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    setErrorMessage(null);

    const tasks = [
      marketplaceApi
        .listMyOrders({ limit: 50 })
        .then((res) => setOrders(res.items))
        .catch((err) => setErrorMessage(extractErrorMessage(err, 'Could not load orders'))),
      marketplaceApi
        .getCart()
        .then((res) => setCart(res))
        .catch(() => undefined),
      marketplaceApi
        .getWishlist()
        .then((res) => setWishlist(res))
        .catch(() => undefined),
      marketplaceApi
        .listBuyerRfqs({ limit: 20 })
        .then((res) => setRfqs(res.items))
        .catch(() => undefined),
      marketplaceApi
        .listAddresses()
        .then((res) => setAddresses(res))
        .catch(() => undefined),
    ];

    await Promise.allSettled(tasks);
    setLoadingData(false);
  }, []);

  useEffect(() => {
    if (!user) return;
    void loadDashboard();
  }, [user, loadDashboard]);

  const metrics = useMemo(() => {
    const activeOrders = orders.filter(
      (o) => !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(o.status),
    );
    const awaitingPayment = orders.filter(
      (o) => o.status === 'PENDING_PAYMENT' || o.status === 'PAYMENT_PROCESSING',
    );
    const totalSpent = orders
      .filter((o) => !['CANCELLED', 'REFUNDED'].includes(o.status))
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const openRfqs = rfqs.filter((r) => r.status === 'OPEN' || r.status === 'QUOTED');
    return { activeOrders, awaitingPayment, totalSpent, openRfqs };
  }, [orders, rfqs]);

  // Strict security gate: NEVER render dashboard shell or data before session verification.
  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  const sidebarItems = buildBuyerNav('/account', access);
  const canOpenSeller = hasPermission(access, 'seller_center.access');
  const recentOrders = orders.slice(0, 6);

  return (
    <div className="dk-shell">
      <Sidebar title="My Account" items={sidebarItems} />
      <main className="dk-dash-main">
        <DashboardHeaderBar
          eyebrow="BUYER DASHBOARD"
          title={`Welcome back, ${user.fullName.split(' ')[0]}`}
          subtitle="Track your orders, manage WaafiPay payments, saved addresses, wishlist, and wholesale quotes."
          user={user}
          roleLabel={user.accountType === 'SELLER' ? 'Seller' : 'Buyer'}
          onSignOut={signOut}
          extra={
            <Link
              href="/products"
              className="dk-pill-btn dk-pill-btn-primary"
              style={{ padding: '9px 18px', fontSize: 13 }}
            >
              <span>Shop marketplace</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          }
        />

        {errorMessage ? (
          <div
            role="alert"
            style={{
              padding: 16,
              borderRadius: 14,
              border: '1px solid #FECACA',
              background: '#FEF2F2',
              color: '#B91C1C',
              fontSize: 13.5,
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        {/* Awaiting Payment Banner */}
        {!loadingData && metrics.awaitingPayment.length > 0 ? (
          <div
            style={{
              borderRadius: 18,
              background: '#FFFBEB',
              border: '1px solid #FDE68A',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: '#92400E' }}>
              <CreditCard size={20} aria-hidden="true" />
              <div style={{ fontSize: 14 }}>
                <strong>
                  {metrics.awaitingPayment.length} order
                  {metrics.awaitingPayment.length > 1 ? 's' : ''} awaiting WaafiPay payment
                </strong>
                <div style={{ fontSize: 12.5, opacity: 0.85 }}>
                  Complete payment so the seller can confirm and ship your items.
                </div>
              </div>
            </div>
            <Link
              href={`/orders/${metrics.awaitingPayment[0].id}`}
              className="dk-pill-btn dk-pill-btn-primary"
              style={{ padding: '9px 18px', fontSize: 13 }}
            >
              <span>Pay now</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        ) : null}

        {/* Live Backend KPIs */}
        {loadingData ? (
          <div className="dk-dash-kpi-grid">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={118} />
            ))}
          </div>
        ) : (
          <div className="dk-dash-kpi-grid">
            <KpiCard
              label="Total Orders"
              value={String(orders.length)}
              hint={`${metrics.activeOrders.length} active · ${metrics.awaitingPayment.length} awaiting payment`}
              icon={<ClipboardList size={18} aria-hidden="true" />}
            />
            <KpiCard
              label="Order Spend"
              value={formatMoney(metrics.totalSpent)}
              hint="Excludes cancelled & refunded orders"
              icon={<CreditCard size={18} aria-hidden="true" />}
            />
            <KpiCard
              label="Cart Items"
              value={String(cart?.totalItemCount ?? 0)}
              hint={cart && cart.subtotal > 0 ? `Subtotal ${formatMoney(cart.subtotal, cart.currency)}` : 'Ready to shop'}
              icon={<ShoppingBag size={18} aria-hidden="true" />}
            />
            <KpiCard
              label="Wishlist & RFQs"
              value={`${wishlist?.itemCount ?? 0} / ${metrics.openRfqs.length}`}
              hint="Saved products / open quotes"
              icon={<Heart size={18} aria-hidden="true" />}
            />
          </div>
        )}

        {/* Main 2-Column Split: Recent Orders + Quick Actions */}
        <div className="dk-dash-split">
          {/* Recent Orders Section */}
          <section className="dk-dash-card" style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B' }}>
                  Recent Orders
                </h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#5D6F68' }}>
                  Track live status, escrow protection &amp; WaafiPay payments.
                </p>
              </div>
              <Link
                href="/orders"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: '#0E5A43',
                  fontSize: 12.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <span>View all</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>

            {loadingData ? (
              <div style={{ display: 'grid', gap: 10 }}>
                <Skeleton height={52} />
                <Skeleton height={52} />
              </div>
            ) : recentOrders.length === 0 ? (
              <div
                style={{
                  display: 'grid',
                  gap: 10,
                  justifyItems: 'center',
                  textAlign: 'center',
                  padding: '28px 16px',
                  borderRadius: 14,
                  background: '#F8FBF9',
                  border: '1px dashed #D6E4DD',
                }}
              >
                <span
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: '#EBF4F0',
                    color: '#0E5A43',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <ClipboardList size={20} aria-hidden="true" />
                </span>
                <strong style={{ fontSize: 15, color: '#10201B' }}>
                  {translate('en', 'ordersEmpty')}
                </strong>
                <span style={{ fontSize: 12.5, color: '#5D6F68', maxWidth: 280 }}>
                  {translate('en', 'ordersEmptyBody')}
                </span>
                <Link
                  href="/products"
                  className="dk-pill-btn dk-pill-btn-primary"
                  style={{ padding: '9px 20px', fontSize: 13, marginTop: 4 }}
                >
                  Browse products
                </Link>
              </div>
            ) : (
              <div className="dk-dash-table-wrap">
                <table className="dk-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Seller</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentOrders.slice(0, 5).map((order) => {
                      const needsPay =
                        order.status === 'PENDING_PAYMENT' || order.status === 'PAYMENT_PROCESSING';
                      return (
                        <tr key={order.id}>
                          <td style={{ fontWeight: 700 }}>
                            {order.orderNumber}
                            <div style={{ fontSize: 11, fontWeight: 400, color: '#647770' }}>
                              {new Date(order.placedAt).toLocaleDateString()} · {order.itemCount} item(s)
                            </div>
                          </td>
                          <td>{order.businessName}</td>
                          <td>
                            <span className={orderStatusBadgeClass(order.status)}>
                              {translate('en', ORDER_STATUS_KEY[order.status])}
                            </span>
                          </td>
                          <td style={{ fontWeight: 800, color: '#0E5A43' }}>
                            {formatMoney(order.totalAmount, order.currency)}
                          </td>
                          <td>
                            <Link
                              href={`/orders/${order.id}`}
                              className={needsPay ? 'dk-pill-btn dk-pill-btn-primary' : 'dk-pill-btn dk-pill-btn-outline'}
                              style={{ padding: '5px 12px', fontSize: 12 }}
                            >
                              {needsPay ? 'Pay now' : 'Details'}
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Compact Quick Actions Panel */}
          <section className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B' }}>
                Quick Actions
              </h2>
              <span style={{ fontSize: 11.5, color: '#5D6F68', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <User size={12} color="#0E5A43" aria-hidden="true" />
                {user.emailVerified || user.phoneVerified ? 'Verified' : 'Unverified'}
              </span>
            </div>

            <div className="dk-dash-quick-grid">
              {[
                {
                  href: '/cart',
                  icon: <ShoppingBag size={17} aria-hidden="true" />,
                  title: 'Shopping Cart',
                  desc: `${cart?.totalItemCount ?? 0} item(s) ready`,
                },
                {
                  href: '/checkout',
                  icon: <CreditCard size={17} aria-hidden="true" />,
                  title: 'Checkout & Pay',
                  desc: addresses.length > 0 ? `${addresses.length} saved address(es)` : 'Add address first',
                },
                {
                  href: '/account/profile',
                  icon: <MapPin size={17} aria-hidden="true" />,
                  title: 'Addresses & Profile',
                  desc: 'Somalia delivery book',
                },
                {
                  href: '/account/rfqs',
                  icon: <FileText size={17} aria-hidden="true" />,
                  title: 'Wholesale RFQs',
                  desc: `${rfqs.length} request(s) · ${metrics.openRfqs.length} active`,
                },
                {
                  href: '/account/security',
                  icon: <Lock size={17} aria-hidden="true" />,
                  title: 'Account Security',
                  desc: user.mfaEnabled ? '2FA enabled' : 'Manage sessions & 2FA',
                },
                canOpenSeller
                  ? {
                      href: '/seller',
                      icon: <Store size={17} aria-hidden="true" />,
                      title: 'Seller Center',
                      desc: 'Products & fulfillment',
                    }
                  : {
                      href: '/seller/onboarding',
                      icon: <Package size={17} aria-hidden="true" />,
                      title: 'Sell on Dukaamo',
                      desc: 'Apply for seller account',
                    },
              ].map((card) => (
                <Link key={card.href} href={card.href} className="dk-dash-quick-item">
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: '#EAF3EF',
                      color: '#0E5A43',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {card.icon}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#10201B' }}>
                      {card.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#5D6F68' }}>{card.desc}</div>
                  </div>
                  <ArrowRight size={14} color="#8BA098" aria-hidden="true" style={{ flexShrink: 0 }} />
                </Link>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
