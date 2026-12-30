'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  DollarSign,
  Inbox,
  Package,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react';
import type {
  OrderSummaryDto,
  ProductSummaryDto,
  RfqRequestDto,
  SellerApplicationDto,
  SellerBusinessDetailDto,
} from '@dukaamo/types';
import { KpiCard, Sidebar, Skeleton, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import {
  buildSellerNav,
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

export default function SellerCenterPage() {
  const { loading, user: sellerUser, access, error, signOut } = useRequireAuth();

  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [rfqs, setRfqs] = useState<RfqRequestDto[]>([]);
  const [businesses, setBusinesses] = useState<SellerBusinessDetailDto[]>([]);
  const [applications, setApplications] = useState<SellerApplicationDto[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const canEnterSeller = hasPermission(access, 'seller_center.access');

  const loadSellerOverview = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);

    // Fire all backend requests in parallel and stream each card/section into UI as soon as it resolves.
    const errors: string[] = [];
    const finish = (label: string, err: unknown) => {
      errors.push(`${label}: ${extractErrorMessage(err, 'failed')}`);
    };

    const tasks = [
      marketplaceApi
        .listSellerOrders({ limit: 50 })
        .then((res) => setOrders(res.items))
        .catch((err) => finish('Orders', err)),
      marketplaceApi
        .listSellerProducts({ limit: 100 })
        .then((res) => setProducts(res.items))
        .catch((err) => finish('Products', err)),
      marketplaceApi
        .listSupplierRfqs({ limit: 50 })
        .then((res) => setRfqs(res.items))
        .catch(() => undefined),
      marketplaceApi
        .listMyBusinesses()
        .then((res) => setBusinesses(res))
        .catch((err) => finish('Businesses', err)),
      marketplaceApi
        .listMySellerApplications()
        .then((res) => setApplications(res))
        .catch(() => undefined),
    ];

    await Promise.allSettled(tasks);
    if (errors.length > 0) {
      setDataError(errors[0]);
    }
    setLoadingData(false);
  }, []);

  useEffect(() => {
    if (!sellerUser || !canEnterSeller) return;
    void loadSellerOverview();
  }, [sellerUser, canEnterSeller, loadSellerOverview]);

  const metrics = useMemo(() => {
    const validOrders = orders.filter((o) => !['CANCELLED', 'REFUNDED'].includes(o.status));
    const totalSales = validOrders.reduce((sum, o) => sum + o.totalAmount, 0);
    const pendingFulfillment = orders.filter((o) =>
      ['PAID', 'CONFIRMED', 'PROCESSING', 'READY_FOR_DELIVERY'].includes(o.status),
    );
    const awaitingPayment = orders.filter(
      (o) => o.status === 'PENDING_PAYMENT' || o.status === 'PAYMENT_PROCESSING',
    );
    const publishedProducts = products.filter((p) => p.status === 'PUBLISHED');
    const pendingProducts = products.filter((p) => p.status === 'PENDING_REVIEW');
    const lowStockProducts = products.filter(
      (p) => p.status === 'PUBLISHED' && p.availableQty <= (p.lowStockThreshold || 5),
    );
    const openRfqs = rfqs.filter((r) => r.status === 'OPEN');
    return {
      totalSales,
      pendingFulfillment,
      awaitingPayment,
      publishedProducts,
      pendingProducts,
      lowStockProducts,
      openRfqs,
    };
  }, [orders, products, rfqs]);

  // Strict security gate: NEVER render Seller Center sidebar, KPIs, or data before auth verification.
  if (loading || !sellerUser) {
    return <DashboardAuthGate loading={loading} error={error} />;
  }

  const visibleItems = buildSellerNav('/seller', access);
  const primaryBusiness = businesses[0] ?? null;
  const isVerified = primaryBusiness?.verificationStatus === 'APPROVED';

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'sellerCenter')} items={visibleItems} />
      <main className="dk-dash-main">
        <DashboardHeaderBar
          eyebrow="SELLER CENTER"
          title={primaryBusiness ? primaryBusiness.displayName : translate('en', 'dashboard')}
          subtitle="Manage your verified storefront, products, inventory, customer orders, and wholesale quotations."
          user={sellerUser}
          roleLabel={access?.roles.join(', ') || sellerUser.accountType}
          onSignOut={signOut}
          extra={
            isVerified ? (
              <VerifiedBadge label={translate('en', 'verifiedSeller')} />
            ) : (
              <Link
                href="/seller/onboarding"
                className="dk-pill-btn dk-pill-btn-outline"
                style={{ padding: '7px 14px', fontSize: 12.5, borderColor: '#F59E0B', color: '#92400E' }}
              >
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Complete verification</span>
              </Link>
            )
          }
        />

        {!canEnterSeller ? (
          <div
            role="alert"
            style={{
              padding: 24,
              borderRadius: 20,
              border: '1px solid #FECACA',
              background: '#FEF2F2',
              display: 'grid',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#B91C1C', fontWeight: 800, fontSize: 16 }}>
              <ShieldAlert size={20} aria-hidden="true" />
              {translate('en', 'accessDeniedTitle')}
            </div>
            <p style={{ margin: 0, color: '#7F1D1D', fontSize: 13.5 }}>
              {translate('en', 'accessDeniedBody')} Active roles:{' '}
              {access?.roles.join(', ') || sellerUser.accountType}.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Link href="/account" className="dk-pill-btn dk-pill-btn-primary" style={{ padding: '9px 18px', fontSize: 13 }}>
                Go to Buyer Dashboard
              </Link>
              <Link href="/seller/onboarding" className="dk-pill-btn dk-pill-btn-outline" style={{ padding: '9px 18px', fontSize: 13 }}>
                {translate('en', 'sellerOnboarding')}
              </Link>
            </div>
          </div>
        ) : (
          <>
            {dataError ? (
              <div
                role="alert"
                style={{
                  padding: 14,
                  borderRadius: 14,
                  border: '1px solid #FDE68A',
                  background: '#FFFBEB',
                  color: '#92400E',
                  fontSize: 13,
                }}
              >
                {dataError}
              </div>
            ) : null}

            {/* Store Status & Alerts Banner */}
            <div
              style={{
                borderRadius: 18,
                padding: '16px 20px',
                background: isVerified ? '#EEF7F3' : '#FFFBEB',
                border: isVerified ? '1px solid #C9E5D8' : '1px solid #FDE68A',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              <div style={{ fontSize: 13.5, fontWeight: 600, color: isVerified ? '#0E5A43' : '#92400E' }}>
                {primaryBusiness ? (
                  <>
                    Business status: <strong>{primaryBusiness.verificationStatus}</strong> ·{' '}
                    {primaryBusiness.shop?.isPublished || primaryBusiness.restaurant?.isPublished
                      ? 'Storefront is live to shoppers'
                      : 'Storefront is still in draft mode'}
                  </>
                ) : applications.length > 0 ? (
                  <>
                    Seller application status: <strong>{applications[0].status}</strong>
                  </>
                ) : (
                  <>No business profile submitted yet — complete KYC onboarding to publish products.</>
                )}
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                <Link
                  href="/seller/shop"
                  style={{ fontSize: 13, fontWeight: 700, color: '#0E5A43', textDecoration: 'none' }}
                >
                  {translate('en', 'myShop')} →
                </Link>
                <Link
                  href="/seller/onboarding"
                  style={{ fontSize: 13, fontWeight: 700, color: '#0E5A43', textDecoration: 'none' }}
                >
                  {translate('en', 'sellerOnboarding')} →
                </Link>
              </div>
            </div>

            {/* Live Backend KPIs */}
            {loadingData ? (
              <div className="dk-dash-kpi-grid">
                {[1, 2, 3, 4].map((idx) => (
                  <Skeleton key={idx} height={118} />
                ))}
              </div>
            ) : (
              <div className="dk-dash-kpi-grid">
                <KpiCard
                  label="Total Sales"
                  value={formatMoney(metrics.totalSales)}
                  hint={`${orders.length - metrics.awaitingPayment.length} non-pending order(s)`}
                  icon={<DollarSign size={18} aria-hidden="true" />}
                />
                <KpiCard
                  label="Total Orders"
                  value={String(orders.length)}
                  trend={
                    metrics.pendingFulfillment.length > 0
                      ? `${metrics.pendingFulfillment.length} need fulfillment`
                      : undefined
                  }
                  hint={`${metrics.awaitingPayment.length} awaiting payment`}
                  icon={<ClipboardList size={18} aria-hidden="true" />}
                />
                <KpiCard
                  label="Total Products"
                  value={String(products.length)}
                  trend={
                    metrics.lowStockProducts.length > 0
                      ? `${metrics.lowStockProducts.length} low stock`
                      : undefined
                  }
                  hint={`${metrics.publishedProducts.length} published · ${metrics.pendingProducts.length} in review`}
                  icon={<Package size={18} aria-hidden="true" />}
                />
                <KpiCard
                  label="Open RFQs"
                  value={String(metrics.openRfqs.length)}
                  hint={`${rfqs.length} total quotation requests`}
                  icon={<Inbox size={18} aria-hidden="true" />}
                />
              </div>
            )}

            {/* Low-Stock Alert Strip */}
            {!loadingData && metrics.lowStockProducts.length > 0 ? (
              <div
                style={{
                  borderRadius: 16,
                  padding: '12px 18px',
                  background: '#FFFBEB',
                  border: '1px solid #FDE68A',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                  color: '#92400E',
                  fontSize: 13.5,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <AlertTriangle size={16} aria-hidden="true" />
                  {metrics.lowStockProducts.length} published product(s) are running low on stock.
                </span>
                <Link
                  href="/seller/products"
                  style={{ fontWeight: 700, color: '#92400E', textDecoration: 'none' }}
                >
                  Restock inventory →
                </Link>
              </div>
            ) : null}

            {/* Main 2-Column Split: Recent Customer Orders + Quick Management */}
            <div className="dk-dash-split">
              <section className="dk-dash-card" style={{ display: 'grid', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B' }}>
                      Recent Customer Orders
                    </h2>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#5D6F68' }}>
                      Confirm paid orders, pack shipments, and update delivery status.
                    </p>
                  </div>
                  <Link
                    href="/seller/orders"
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
                    <span>Manage all</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>

                {loadingData ? (
                  <Skeleton height={110} />
                ) : orders.length === 0 ? (
                  <div
                    style={{
                      display: 'grid',
                      gap: 8,
                      justifyItems: 'center',
                      textAlign: 'center',
                      padding: '28px 16px',
                      borderRadius: 14,
                      background: '#F8FBF9',
                      border: '1px dashed #D6E4DD',
                      color: '#5D6F68',
                      fontSize: 13,
                    }}
                  >
                    <strong style={{ color: '#10201B', fontSize: 14.5 }}>
                      No customer orders yet
                    </strong>
                    <span>
                      Once buyers place orders, they will appear here automatically.
                    </span>
                  </div>
                ) : (
                  <div className="dk-dash-table-wrap">
                    <table className="dk-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Items</th>
                          <th>Status</th>
                          <th>Total</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.slice(0, 5).map((order) => (
                          <tr key={order.id}>
                            <td style={{ fontWeight: 700 }}>
                              {order.orderNumber}
                              <div style={{ fontSize: 11, fontWeight: 400, color: '#647770' }}>
                                {new Date(order.placedAt).toLocaleDateString()}
                              </div>
                            </td>
                            <td>{order.itemCount}</td>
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
                                href="/seller/orders"
                                className="dk-pill-btn dk-pill-btn-outline"
                                style={{ padding: '5px 12px', fontSize: 12 }}
                              >
                                Fulfill
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Compact Quick Management Panel */}
              <section className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B' }}>
                  Quick Management
                </h2>
                <div className="dk-dash-quick-grid">
                  {[
                    {
                      href: '/seller/orders',
                      icon: <ClipboardList size={17} aria-hidden="true" />,
                      title: 'Orders & Fulfillment',
                      desc: `${metrics.pendingFulfillment.length} awaiting action · ${orders.length} total`,
                    },
                    {
                      href: '/seller/products',
                      icon: <Package size={17} aria-hidden="true" />,
                      title: 'Products & Inventory',
                      desc: `${metrics.publishedProducts.length} live · Create & restock`,
                    },
                    {
                      href: '/seller/shop',
                      icon: <Store size={17} aria-hidden="true" />,
                      title: 'Shop & Restaurant',
                      desc: 'Logo, banner & publishing',
                    },
                    {
                      href: '/seller/rfqs',
                      icon: <Inbox size={17} aria-hidden="true" />,
                      title: 'Wholesale RFQs',
                      desc: `${metrics.openRfqs.length} open buyer quote(s)`,
                    },
                    {
                      href: '/seller/wallet',
                      icon: <Wallet size={17} aria-hidden="true" />,
                      title: 'Wallet & Payouts',
                      desc: 'Balances, escrow & withdrawals',
                    },
                    {
                      href: '/seller/onboarding',
                      icon: <ShieldCheck size={17} aria-hidden="true" />,
                      title: 'KYC Verification',
                      desc: 'Business License & status',
                    },
                    {
                      href: '/account/security',
                      icon: <Settings size={17} aria-hidden="true" />,
                      title: 'Security & Sessions',
                      desc: '2FA & connected devices',
                    },
                  ].map((tile) => (
                    <Link key={tile.href} href={tile.href} className="dk-dash-quick-item">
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
                        {tile.icon}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: '#10201B' }}>
                          {tile.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#5D6F68' }}>{tile.desc}</div>
                      </div>
                      <ArrowRight size={14} color="#8BA098" aria-hidden="true" style={{ flexShrink: 0 }} />
                    </Link>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
