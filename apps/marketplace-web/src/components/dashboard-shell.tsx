'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  ClipboardList,
  FileText,
  Heart,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Store,
  User,
  Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { AccessControlSummary, AuthUser } from '@dukaamo/types';
import { Skeleton } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';

export type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  current?: boolean;
};

export function buildBuyerNav(pathname: string | null, access?: AccessControlSummary | null): NavItem[] {
  const items: NavItem[] = [
    {
      href: '/account',
      label: 'Buyer Dashboard',
      icon: <LayoutDashboard size={17} aria-hidden="true" />,
      current: pathname === '/account',
    },
    {
      href: '/orders',
      label: translate('en', 'ordersTitle'),
      icon: <ClipboardList size={17} aria-hidden="true" />,
      current: pathname === '/orders' || Boolean(pathname?.startsWith('/orders/')),
    },
    {
      href: '/cart',
      label: translate('en', 'cartTitle'),
      icon: <ShoppingBag size={17} aria-hidden="true" />,
      current: pathname === '/cart' || pathname === '/checkout',
    },
    {
      href: '/wishlist',
      label: translate('en', 'wishlistTitle'),
      icon: <Heart size={17} aria-hidden="true" />,
      current: pathname === '/wishlist',
    },
    {
      href: '/account/rfqs',
      label: translate('en', 'myRfqs'),
      icon: <FileText size={17} aria-hidden="true" />,
      current: pathname === '/account/rfqs',
    },
    {
      href: '/account/profile',
      label: translate('en', 'profilePreferences'),
      icon: <User size={17} aria-hidden="true" />,
      current: pathname === '/account/profile',
    },
    {
      href: '/account/security',
      label: translate('en', 'accountSecurity'),
      icon: <Lock size={17} aria-hidden="true" />,
      current: pathname === '/account/security',
    },
  ];

  if (hasPermission(access, 'seller_center.access')) {
    items.push({
      href: '/seller',
      label: translate('en', 'sellerCenter'),
      icon: <Store size={17} aria-hidden="true" />,
    });
  }

  items.push({
    href: '/',
    label: 'Back to Marketplace',
    icon: <ArrowLeft size={16} aria-hidden="true" />,
  });

  return items;
}

export function buildSellerNav(pathname: string | null, access?: AccessControlSummary | null): NavItem[] {
  const defs = [
    {
      href: '/seller',
      label: translate('en', 'dashboard'),
      icon: <LayoutDashboard size={17} aria-hidden="true" />,
      current: pathname === '/seller',
      perm: 'seller_center.access',
    },
    {
      href: '/seller/orders',
      label: translate('en', 'sellerOrdersTitle'),
      icon: <ClipboardList size={17} aria-hidden="true" />,
      current: pathname === '/seller/orders',
      perm: 'orders.read',
    },
    {
      href: '/seller/products',
      label: translate('en', 'products'),
      icon: <Package size={17} aria-hidden="true" />,
      current: pathname === '/seller/products',
      perm: 'products.read',
    },
    {
      href: '/seller/shop',
      label: translate('en', 'myShop'),
      icon: <Store size={17} aria-hidden="true" />,
      current: pathname === '/seller/shop',
      perm: 'shops.manage',
    },
    {
      href: '/seller/rfqs',
      label: translate('en', 'rfqInbox'),
      icon: <Inbox size={17} aria-hidden="true" />,
      current: pathname === '/seller/rfqs',
      perm: 'quotes.read',
    },
    {
      href: '/seller/wallet',
      label: 'Wallet & Payouts',
      icon: <Wallet size={17} aria-hidden="true" />,
      current: pathname === '/seller/wallet',
      perm: 'wallet.read',
    },
    {
      href: '/seller/onboarding',
      label: translate('en', 'sellerOnboarding'),
      icon: <ShieldCheck size={17} aria-hidden="true" />,
      current: pathname === '/seller/onboarding',
      perm: 'seller_center.access',
    },
    {
      href: '/account/profile',
      label: translate('en', 'profile'),
      icon: <User size={17} aria-hidden="true" />,
      current: pathname === '/account/profile',
      perm: 'profile.read',
    },
    {
      href: '/account/security',
      label: translate('en', 'settings'),
      icon: <Lock size={17} aria-hidden="true" />,
      current: pathname === '/account/security',
      perm: 'profile.read',
    },
  ];

  const filtered = access ? defs.filter((item) => hasPermission(access, item.perm)) : defs;
  return [
    ...filtered,
    {
      href: '/',
      label: 'Back to Marketplace',
      icon: <ArrowLeft size={16} aria-hidden="true" />,
    },
  ];
}

export function DashboardAuthGate({
  loading,
  error,
}: {
  loading: boolean;
  error: string | null;
}) {
  if (error) {
    return (
      <main className="dk-dash-gate">
        <div
          role="alert"
          style={{
            maxWidth: 460,
            width: '100%',
            padding: 28,
            borderRadius: 20,
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            color: '#991B1B',
            display: 'grid',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: 16 }}>
            <ShieldAlert size={20} aria-hidden="true" />
            Session verification failed
          </div>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{error}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <Link href="/auth/login" className="dk-pill-btn dk-pill-btn-primary" style={{ padding: '10px 20px', fontSize: 13 }}>
              Go to Sign In
            </Link>
            <Link href="/" className="dk-pill-btn dk-pill-btn-outline" style={{ padding: '10px 20px', fontSize: 13 }}>
              Back to Marketplace
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="dk-dash-gate" aria-busy={loading} aria-label="Verifying session">
      <div
        style={{
          maxWidth: 420,
          width: '100%',
          padding: 28,
          borderRadius: 20,
          background: '#FFFFFF',
          border: '1px solid #E3EDE8',
          boxShadow: '0 10px 30px rgba(13, 46, 37, 0.06)',
          display: 'grid',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#0E5A43', fontWeight: 700, fontSize: 14 }}>
          <ShieldCheck size={18} aria-hidden="true" />
          Verifying secure session…
        </div>
        <Skeleton height={22} width="72%" />
        <Skeleton height={16} width="54%" />
        <Skeleton height={44} />
      </div>
    </main>
  );
}

export function DashboardHeaderBar({
  eyebrow,
  title,
  subtitle,
  user,
  roleLabel,
  onSignOut,
  extra,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  user: AuthUser;
  roleLabel?: string;
  onSignOut?: () => void;
  extra?: ReactNode;
}) {
  return (
    <header className="dk-dash-header">
      <div>
        <span className="dk-eyebrow">{eyebrow}</span>
        <h1 className="dk-section-title" style={{ marginTop: 6 }}>
          {title}
        </h1>
        {subtitle ? (
          <p style={{ margin: '6px 0 0', fontSize: 14, color: '#536760', maxWidth: 620 }}>{subtitle}</p>
        ) : null}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {extra}
        <Link
          href="/"
          className="dk-pill-btn dk-pill-btn-outline"
          style={{ padding: '7px 14px', fontSize: 12.5 }}
        >
          <ArrowLeft size={13} aria-hidden="true" />
          <span>Storefront</span>
        </Link>
        <Link
          href="/account/profile"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '7px 14px',
            borderRadius: 999,
            background: '#FFFFFF',
            border: '1px solid #DCE8E2',
            color: '#10201B',
            fontSize: 13,
            fontWeight: 600,
            textDecoration: 'none',
          }}
        >
          <span
            style={{
              width: 24,
              height: 24,
              borderRadius: '50%',
              background: '#0E5A43',
              color: '#FFFFFF',
              display: 'grid',
              placeItems: 'center',
              fontSize: 11,
              fontWeight: 800,
            }}
          >
            {(user.fullName || 'U').slice(0, 1).toUpperCase()}
          </span>
          <span>{user.fullName}</span>
          {roleLabel ? (
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                background: '#EDF5F1',
                color: '#0E5A43',
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              {roleLabel}
            </span>
          ) : null}
        </Link>
        {onSignOut ? (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="dk-pill-btn dk-pill-btn-outline"
            style={{ padding: '8px 16px', fontSize: 13 }}
          >
            <LogOut size={14} aria-hidden="true" />
            <span>{translate('en', 'signOut')}</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
