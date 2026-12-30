'use client';

import {
  Award,
  Banknote,
  BookOpen,
  Building2,
  CreditCard,
  FolderTree,
  History,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  Package,
  Percent,
  Scale,
  Settings,
  ShoppingBag,
  Store,
  Tag,
  Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { AccessControlSummary } from '@dukaamo/types';
import { hasAnyPermission, translate } from '@dukaamo/shared';

export type AdminNavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  current?: boolean;
};

type AdminNavDef = AdminNavItem & { perms: readonly string[] };

const ADMIN_NAV_DEFS: AdminNavDef[] = [
  {
    href: '/',
    label: translate('en', 'overview'),
    icon: <LayoutDashboard size={16} aria-hidden="true" />,
    perms: ['admin_portal.access'],
  },
  {
    href: '/sellers',
    label: 'Seller KYC',
    icon: <Store size={16} aria-hidden="true" />,
    perms: ['sellers.verify'],
  },
  {
    href: '/businesses',
    label: 'Businesses',
    icon: <Building2 size={16} aria-hidden="true" />,
    perms: ['sellers.verify'],
  },
  {
    href: '/catalog',
    label: 'Products',
    icon: <Package size={16} aria-hidden="true" />,
    perms: ['products.moderate'],
  },
  {
    href: '/categories',
    label: 'Categories',
    icon: <FolderTree size={16} aria-hidden="true" />,
    perms: ['categories.manage'],
  },
  {
    href: '/brands',
    label: 'Brands',
    icon: <Award size={16} aria-hidden="true" />,
    perms: ['brands.manage'],
  },
  {
    href: '/orders',
    label: translate('en', 'orders'),
    icon: <ShoppingBag size={16} aria-hidden="true" />,
    perms: ['orders.read', 'orders.manage_all'],
  },
  {
    href: '/payments',
    label: translate('en', 'payments'),
    icon: <CreditCard size={16} aria-hidden="true" />,
    perms: ['payments.read', 'payments.reconcile', 'payments.manage'],
  },
  {
    href: '/payments/settings',
    label: 'WaafiPay Config',
    icon: <Settings size={16} aria-hidden="true" />,
    perms: ['payments.manage'],
  },
  {
    href: '/ledger',
    label: 'Ledger & Escrow',
    icon: <BookOpen size={16} aria-hidden="true" />,
    perms: ['ledger.read'],
  },
  {
    href: '/withdrawals',
    label: 'Withdrawals',
    icon: <Banknote size={16} aria-hidden="true" />,
    perms: ['withdrawals.approve'],
  },
  {
    href: '/commissions',
    label: 'Commissions',
    icon: <Percent size={16} aria-hidden="true" />,
    perms: ['commissions.manage'],
  },
  {
    href: '/disputes',
    label: 'Disputes',
    icon: <Scale size={16} aria-hidden="true" />,
    perms: ['disputes.resolve'],
  },
  {
    href: '/promotions',
    label: 'Promotions',
    icon: <Tag size={16} aria-hidden="true" />,
    perms: ['promotions.manage'],
  },
  {
    href: '/ads',
    label: 'Ad Campaigns',
    icon: <Megaphone size={16} aria-hidden="true" />,
    perms: ['ads.manage'],
  },
  {
    href: '/users',
    label: 'Users',
    icon: <Users size={16} aria-hidden="true" />,
    perms: ['users.manage'],
  },
  {
    href: '/roles',
    label: 'Roles & Access',
    icon: <KeyRound size={16} aria-hidden="true" />,
    perms: ['roles.manage'],
  },
  {
    href: '/audit-logs',
    label: 'Audit Logs',
    icon: <History size={16} aria-hidden="true" />,
    perms: ['audit_logs.read'],
  },
];

export function buildAdminNav(
  pathname: string | null,
  access?: AccessControlSummary | null,
): AdminNavItem[] {
  const filtered = access
    ? ADMIN_NAV_DEFS.filter((def) => hasAnyPermission(access, def.perms))
    : ADMIN_NAV_DEFS;

  return filtered.map(({ href, label, icon }) => {
    let current = false;
    if (href === '/') {
      current = pathname === '/';
    } else if (href === '/payments') {
      current = pathname === '/payments';
    } else {
      current = pathname === href || Boolean(pathname?.startsWith(`${href}/`));
    }
    return { href, label, icon, current };
  });
}
