'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  BookOpen,
  CreditCard,
  History,
  KeyRound,
  LogOut,
  Megaphone,
  Package,
  Percent,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Users,
} from 'lucide-react';
import type { AccessControlSummary, AuthSessionSummary, AuthUser } from '@dukaamo/types';
import { Button, KpiCard, Sidebar, VerifiedBadge } from '@dukaamo/ui';
import { hasAnyPermission, hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../components/admin-nav';
import { adminApi, extractAdminError } from '../lib/admin-auth-client';

type AdminLiveMetrics = {
  pendingSellers: number | null;
  totalBusinesses: number | null;
  pendingProducts: number | null;
  totalOrders: number | null;
  totalPayments: number | null;
  ledgerAccounts: number | null;
};

export default function AdminHomePage() {
  const router = useRouter();
  const [authChecking, setAuthChecking] = useState(true);
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [sessions, setSessions] = useState<AuthSessionSummary[]>([]);
  const [metrics, setMetrics] = useState<AdminLiveMetrics>({
    pendingSellers: null,
    totalBusinesses: null,
    pendingProducts: null,
    totalOrders: null,
    totalPayments: null,
    ledgerAccounts: null,
  });
  const [backendStatus, setBackendStatus] = useState('Checking API connection…');

  const loadMetrics = useCallback(async (acc: AccessControlSummary) => {
    const next: AdminLiveMetrics = {
      pendingSellers: null,
      totalBusinesses: null,
      pendingProducts: null,
      totalOrders: null,
      totalPayments: null,
      ledgerAccounts: null,
    };

    const tasks: Array<Promise<void>> = [];

    if (hasPermission(acc, 'sellers.verify')) {
      tasks.push(
        adminApi
          .adminListSellerApplications({ status: 'SUBMITTED', limit: 1 })
          .then((r) => {
            next.pendingSellers = r.meta.total;
          })
          .catch(() => undefined),
      );
      tasks.push(
        adminApi
          .adminListBusinesses({ limit: 1 })
          .then((r) => {
            next.totalBusinesses = r.meta.total;
          })
          .catch(() => undefined),
      );
    }

    if (hasPermission(acc, 'products.moderate')) {
      tasks.push(
        adminApi
          .adminListCatalogProducts({ status: 'PENDING_REVIEW', limit: 1 })
          .then((r) => {
            next.pendingProducts = r.meta.total;
          })
          .catch(() => undefined),
      );
    }

    if (hasAnyPermission(acc, ['orders.read', 'orders.manage_all'])) {
      tasks.push(
        adminApi
          .listAdminOrders({ limit: 1 })
          .then((r) => {
            next.totalOrders = r.meta.total;
          })
          .catch(() => undefined),
      );
    }

    if (hasAnyPermission(acc, ['payments.read', 'payments.manage', 'payments.reconcile'])) {
      tasks.push(
        adminApi
          .listAdminPayments({ limit: 1 })
          .then((r) => {
            next.totalPayments = r.meta.total;
          })
          .catch(() => undefined),
      );
    }

    if (hasPermission(acc, 'ledger.read')) {
      tasks.push(
        adminApi
          .listLedgerAccounts()
          .then((r) => {
            next.ledgerAccounts = r.length;
          })
          .catch(() => undefined),
      );
    }

    await Promise.allSettled(tasks);
    setMetrics(next);
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const [meRes, accessRes] = await Promise.all([adminApi.me(), adminApi.getMyAccess()]);
      if (meRes.user.accountType === 'ADMIN' && accessRes.canAccessAdminPortal) {
        setAdminUser(meRes.user);
        setAccess(accessRes);
        setAuthChecking(false);
        const list = await adminApi.listSessions().catch(() => []);
        setSessions(list);
        void loadMetrics(accessRes);
      } else {
        setAdminUser(null);
        setAccess(null);
        router.replace('/login');
      }
    } catch {
      setAdminUser(null);
      setAccess(null);
      setSessions([]);
      router.replace('/login');
    }
  }, [loadMetrics, router]);

  useEffect(() => {
    void loadSession();
    Promise.all([adminApi.getHealth(), adminApi.getPlatformInfo()])
      .then(([health, info]) => {
        setBackendStatus(
          `API ${health.status} · ${info.locales.length} locales · ${info.defaultCurrency}`,
        );
      })
      .catch((error) => {
        setBackendStatus(extractAdminError(error, 'API offline'));
      });
  }, [loadSession]);

  async function handleLogout() {
    await adminApi.logout().catch(() => undefined);
    setAdminUser(null);
    setAccess(null);
    setSessions([]);
    router.replace('/login');
  }

  if (authChecking || !adminUser || !access) {
    return (
      <main
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#F5F9F7',
          color: '#0E5A43',
          fontSize: 14,
          fontWeight: 600,
        }}
      >
        Verifying admin session…
      </main>
    );
  }

  const visibleItems = buildAdminNav('/', access);
  const canManageRoles = hasPermission(access, 'roles.manage');
  const canVerifySellers = hasPermission(access, 'sellers.verify');
  const canManageCatalog = hasAnyPermission(access, [
    'products.moderate',
    'categories.manage',
    'brands.manage',
  ]);
  const canViewOrders = hasAnyPermission(access, ['orders.read', 'orders.manage_all']);
  const canViewPayments = hasAnyPermission(access, [
    'payments.read',
    'payments.reconcile',
    'payments.manage',
  ]);
  const canViewLedger = hasPermission(access, 'ledger.read');

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={visibleItems} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">SUPER ADMIN GOVERNANCE</span>
            <h1 className="dk-h1" style={{ margin: '6px 0 0' }}>
              {translate('en', 'overview')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0', fontSize: 13 }}>
              {backendStatus} · Isolated Super Admin Portal
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <VerifiedBadge label="Super Admin Portal" />
            {adminUser ? (
              <Button variant="secondary" size="sm" onClick={() => void handleLogout()}>
                <LogOut size={15} aria-hidden="true" />
                <span>{translate('en', 'signOut')}</span>
              </Button>
            ) : (
              <Link href="/login" className="dk-btn dk-btn-primary dk-btn-sm">
                <ShieldCheck size={15} aria-hidden="true" />
                <span>{translate('en', 'signIn')}</span>
              </Link>
            )}
          </div>
        </header>

        <div className="dk-admin-kpi-grid">
          <KpiCard
            label="Pending Seller Approvals"
            value={metrics.pendingSellers !== null ? String(metrics.pendingSellers) : '—'}
            hint={metrics.totalBusinesses !== null ? `${metrics.totalBusinesses} registered business(es)` : 'Submitted KYC applications'}
            icon={<Store size={18} aria-hidden="true" />}
          />
          <KpiCard
            label="Products Pending Review"
            value={metrics.pendingProducts !== null ? String(metrics.pendingProducts) : '—'}
            hint="Awaiting moderation decision"
            icon={<Package size={18} aria-hidden="true" />}
          />
          <KpiCard
            label="Total Orders"
            value={metrics.totalOrders !== null ? String(metrics.totalOrders) : '—'}
            hint="Live marketplace orders"
            icon={<ShoppingBag size={18} aria-hidden="true" />}
          />
          <KpiCard
            label="Payments & Ledger"
            value={metrics.totalPayments !== null ? String(metrics.totalPayments) : '—'}
            hint={metrics.ledgerAccounts !== null ? `${metrics.ledgerAccounts} ledger accounts` : 'WaafiPay escrow records'}
            icon={<CreditCard size={18} aria-hidden="true" />}
          />
        </div>

        {/* Compact Admin Consoles Directory */}
        <section style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h2 className="dk-h3" style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B' }}>
              Admin Consoles
            </h2>
            <span className="dk-caption" style={{ margin: 0 }}>
              Signed in as <strong>{adminUser.fullName}</strong> · {access.roles.join(', ')} · {sessions.length} active session(s)
            </span>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: 12,
            }}
          >
            {[
              canVerifySellers && {
                href: '/sellers',
                icon: <Store size={17} aria-hidden="true" />,
                title: 'Seller KYC Queue',
                desc: 'Review Business Licenses & approve sellers',
              },
              canVerifySellers && {
                href: '/businesses',
                icon: <ShieldCheck size={17} aria-hidden="true" />,
                title: 'Verified Businesses',
                desc: 'Control public shop & restaurant visibility',
              },
              canManageCatalog && {
                href: '/catalog',
                icon: <Package size={17} aria-hidden="true" />,
                title: 'Product Moderation',
                desc: 'Approve, reject & govern product listings',
              },
              canManageCatalog && {
                href: '/categories',
                icon: <BookOpen size={17} aria-hidden="true" />,
                title: 'Categories (EN / SO)',
                desc: 'Manage bilingual catalog taxonomy',
              },
              canManageCatalog && {
                href: '/brands',
                icon: <CreditCard size={17} aria-hidden="true" />,
                title: 'Brand Registry',
                desc: 'Create & edit verified marketplace brands',
              },
              canViewOrders && {
                href: '/orders',
                icon: <ShoppingBag size={17} aria-hidden="true" />,
                title: 'Orders & Interventions',
                desc: 'Inspect orders & apply audited transitions',
              },
              canViewPayments && {
                href: '/payments',
                icon: <CreditCard size={17} aria-hidden="true" />,
                title: 'Payments & Refunds',
                desc: 'Reconcile charges, refunds & escrow',
              },
              canViewPayments && {
                href: '/payments/settings',
                icon: <KeyRound size={17} aria-hidden="true" />,
                title: 'WaafiPay Settings',
                desc: 'Sandbox / Live credentials & test tool',
              },
              canViewLedger && {
                href: '/ledger',
                icon: <BookOpen size={17} aria-hidden="true" />,
                title: 'Ledger & Escrow',
                desc: 'Double-entry accounts, journals & escrow',
              },
              hasPermission(access, 'withdrawals.approve') && {
                href: '/withdrawals',
                icon: <Banknote size={17} aria-hidden="true" />,
                title: 'Withdrawals',
                desc: 'Approve or reject seller payouts',
              },
              hasPermission(access, 'commissions.manage') && {
                href: '/commissions',
                icon: <Percent size={17} aria-hidden="true" />,
                title: 'Commissions',
                desc: 'Default rates & payout thresholds',
              },
              hasPermission(access, 'disputes.resolve') && {
                href: '/disputes',
                icon: <Scale size={17} aria-hidden="true" />,
                title: 'Disputes',
                desc: 'Resolve disputed escrow & orders',
              },
              hasPermission(access, 'promotions.manage') && {
                href: '/promotions',
                icon: <Tag size={17} aria-hidden="true" />,
                title: 'Promotions',
                desc: 'Manage coupons & discount rules',
              },
              hasPermission(access, 'ads.manage') && {
                href: '/ads',
                icon: <Megaphone size={17} aria-hidden="true" />,
                title: 'Ad Campaigns',
                desc: 'Hero & search sponsored placements',
              },
              hasPermission(access, 'users.manage') && {
                href: '/users',
                icon: <Users size={17} aria-hidden="true" />,
                title: 'Users',
                desc: 'Inspect & suspend/activate accounts',
              },
              canManageRoles && {
                href: '/roles',
                icon: <KeyRound size={17} aria-hidden="true" />,
                title: 'Roles & Permissions',
                desc: 'Manage RBAC roles & user assignments',
              },
              hasPermission(access, 'audit_logs.read') && {
                href: '/audit-logs',
                icon: <History size={17} aria-hidden="true" />,
                title: 'Audit Logs',
                desc: 'Inspect immutable admin & payment trail',
              },
            ]
              .filter((x): x is Exclude<typeof x, false> => Boolean(x))
              .map((consoleItem) => (
                <Link
                  key={consoleItem.href}
                  href={consoleItem.href}
                  className="dk-card"
                  style={{
                    padding: '13px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    textDecoration: 'none',
                    color: 'inherit',
                    borderRadius: 14,
                  }}
                >
                  <span
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      background: '#EFF6F3',
                      color: '#0E5A43',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {consoleItem.icon}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: '#10201B' }}>
                      {consoleItem.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#5D6F68', marginTop: 1 }}>
                      {consoleItem.desc}
                    </div>
                  </div>
                  <ArrowRight size={14} color="#8BA098" aria-hidden="true" style={{ flexShrink: 0 }} />
                </Link>
              ))}
          </div>
        </section>
      </main>
    </div>
  );
}
