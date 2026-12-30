import type { RoleScope } from '@dukaamo/types';

export const SYSTEM_PERMISSIONS = [
  { code: 'profile.read', resource: 'profile', action: 'read', description: 'Read own profile and sessions' },
  { code: 'profile.update', resource: 'profile', action: 'update', description: 'Update own profile and preferences' },
  { code: 'orders.read', resource: 'orders', action: 'read', description: 'Read authorized orders' },
  { code: 'orders.create', resource: 'orders', action: 'create', description: 'Place customer orders' },
  { code: 'cart.manage', resource: 'cart', action: 'manage', description: 'Manage own shopping cart' },
  { code: 'wishlist.manage', resource: 'wishlist', action: 'manage', description: 'Manage own product wishlist' },
  { code: 'orders.fulfill', resource: 'orders', action: 'fulfill', description: 'Fulfill and update seller orders' },
  { code: 'orders.manage_all', resource: 'orders', action: 'manage_all', description: 'Platform-wide order intervention' },
  { code: 'products.read', resource: 'products', action: 'read', description: 'Read catalog and draft products' },
  { code: 'products.write', resource: 'products', action: 'write', description: 'Create and update own business products' },
  { code: 'products.moderate', resource: 'products', action: 'moderate', description: 'Approve or reject marketplace listings' },
  { code: 'categories.manage', resource: 'categories', action: 'manage', description: 'Create and maintain platform category taxonomy' },
  { code: 'brands.manage', resource: 'brands', action: 'manage', description: 'Create and maintain platform brand registry' },
  { code: 'quotes.read', resource: 'quotes', action: 'read', description: 'Read own RFQ requests and supplier quotations' },
  { code: 'quotes.request', resource: 'quotes', action: 'request', description: 'Raise bulk requests for quotation with suppliers' },
  { code: 'quotes.respond', resource: 'quotes', action: 'respond', description: 'Respond to buyer RFQs with supplier quotations' },
  { code: 'shops.manage', resource: 'shops', action: 'manage', description: 'Manage own shop or restaurant profile' },
  { code: 'seller_center.access', resource: 'seller_center', action: 'access', description: 'Access Seller Center workspace' },
  { code: 'staff.manage', resource: 'staff', action: 'manage', description: 'Invite and manage seller staff permissions' },
  { code: 'wallet.read', resource: 'wallet', action: 'read', description: 'View seller wallet balances' },
  { code: 'withdrawals.request', resource: 'withdrawals', action: 'request', description: 'Request seller payouts' },
  { code: 'withdrawals.approve', resource: 'withdrawals', action: 'approve', description: 'Approve or reject seller withdrawals' },
  { code: 'ledger.read', resource: 'ledger', action: 'read', description: 'Inspect double-entry escrow ledger' },
  { code: 'commissions.manage', resource: 'commissions', action: 'manage', description: 'Configure platform commission rules' },
  { code: 'payments.reconcile', resource: 'payments', action: 'reconcile', description: 'Inspect and reconcile payments' },
  { code: 'payments.read', resource: 'payments', action: 'read', description: 'View platform payment records and escrow state' },
  { code: 'payments.manage', resource: 'payments', action: 'manage', description: 'Manage payment records, escrow release and refunds' },
  { code: 'ads.manage', resource: 'ads', action: 'manage', description: 'Manage advertising campaigns and placements' },
  { code: 'promotions.manage', resource: 'promotions', action: 'manage', description: 'Manage platform coupons and promotions' },
  { code: 'sellers.verify', resource: 'sellers', action: 'verify', description: 'Review seller KYC and verify businesses' },
  { code: 'disputes.resolve', resource: 'disputes', action: 'resolve', description: 'Manage support tickets and disputes' },
  { code: 'audit_logs.read', resource: 'audit_logs', action: 'read', description: 'Inspect operational audit logs' },
  { code: 'roles.manage', resource: 'roles', action: 'manage', description: 'Manage RBAC roles and assignments' },
  { code: 'users.manage', resource: 'users', action: 'manage', description: 'Manage platform user accounts' },
  { code: 'platform.settings.write', resource: 'platform', action: 'settings.write', description: 'Modify platform settings and feature flags' },
  { code: 'admin_portal.access', resource: 'admin_portal', action: 'access', description: 'Access independent Super Admin web portal' },
] as const;

export type SystemPermissionCode = (typeof SYSTEM_PERMISSIONS)[number]['code'];

export type SystemRoleDefinition = {
  code: string;
  name: string;
  description: string;
  scope: RoleScope;
  permissions: readonly SystemPermissionCode[];
};

export const SYSTEM_ROLES: readonly SystemRoleDefinition[] = [
  {
    code: 'CUSTOMER',
    name: 'Customer',
    description: 'Standard marketplace shopper for retail, wholesale, and restaurant orders',
    scope: 'MARKETPLACE',
    permissions: ['profile.read', 'profile.update', 'orders.read', 'orders.create', 'cart.manage', 'wishlist.manage', 'quotes.read', 'quotes.request'],
  },
  {
    code: 'SELLER_OWNER',
    name: 'Seller Owner',
    description: 'Verified or onboarding business owner managing shop, catalog, staff, and payouts',
    scope: 'BUSINESS',
    permissions: [
      'profile.read',
      'profile.update',
      'cart.manage',
      'wishlist.manage',
      'seller_center.access',
      'shops.manage',
      'products.read',
      'products.write',
      'orders.read',
      'orders.fulfill',
      'staff.manage',
      'wallet.read',
      'withdrawals.request',
      'quotes.read',
      'quotes.respond',
    ],
  },
  {
    code: 'SELLER_MANAGER',
    name: 'Seller Manager',
    description: 'Seller staff manager overseeing catalog and order fulfillment without payout or staff admin rights',
    scope: 'BUSINESS',
    permissions: [
      'profile.read',
      'cart.manage',
      'wishlist.manage',
      'seller_center.access',
      'products.read',
      'products.write',
      'orders.read',
      'orders.fulfill',
      'quotes.read',
      'quotes.respond',
    ],
  },
  {
    code: 'SELLER_CATALOG',
    name: 'Seller Catalog Editor',
    description: 'Seller staff restricted to catalog product management',
    scope: 'BUSINESS',
    permissions: ['profile.read', 'cart.manage', 'wishlist.manage', 'seller_center.access', 'products.read', 'products.write'],
  },
  {
    code: 'SELLER_ORDERS',
    name: 'Seller Order Fulfillment',
    description: 'Seller staff restricted to reading and fulfilling orders',
    scope: 'BUSINESS',
    permissions: ['profile.read', 'cart.manage', 'wishlist.manage', 'seller_center.access', 'orders.read', 'orders.fulfill'],
  },
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Full platform governance across operations, RBAC, finance, marketing, and security',
    scope: 'PLATFORM',
    permissions: SYSTEM_PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'FINANCE_ADMIN',
    name: 'Finance Admin',
    description: 'Least-privilege finance role for ledger, payments, commissions, and withdrawal approvals',
    scope: 'PLATFORM',
    permissions: [
      'admin_portal.access',
      'profile.read',
      'ledger.read',
      'payments.read',
      'payments.reconcile',
      'payments.manage',
      'withdrawals.approve',
      'commissions.manage',
      'orders.read',
      'audit_logs.read',
    ],
  },
  {
    code: 'MARKETING_ADMIN',
    name: 'Marketing Admin',
    description: 'Least-privilege marketing role for advertising campaigns and platform promotions',
    scope: 'PLATFORM',
    permissions: [
      'admin_portal.access',
      'profile.read',
      'ads.manage',
      'promotions.manage',
      'products.read',
    ],
  },
  {
    code: 'OPS_ADMIN',
    name: 'Operations Admin',
    description: 'Marketplace operations role for seller verification and product moderation',
    scope: 'PLATFORM',
    permissions: [
      'admin_portal.access',
      'profile.read',
      'sellers.verify',
      'products.read',
      'products.moderate',
      'categories.manage',
      'brands.manage',
      'orders.read',
      'orders.manage_all',
      'audit_logs.read',
    ],
  },
  {
    code: 'SUPPORT_ADMIN',
    name: 'Support Admin',
    description: 'Customer & seller support role for disputes and ticket resolution without financial approval rights',
    scope: 'PLATFORM',
    permissions: [
      'admin_portal.access',
      'profile.read',
      'disputes.resolve',
      'orders.read',
    ],
  },
] as const;

export const DEFAULT_ROLE_BY_ACCOUNT_TYPE: Record<'CUSTOMER' | 'SELLER' | 'ADMIN', string> = {
  CUSTOMER: 'CUSTOMER',
  SELLER: 'SELLER_OWNER',
  ADMIN: 'SUPER_ADMIN',
};

export const SENSITIVE_SUBJECT_FIELDS = {
  Business: ['payoutAccount', 'kycDocumentRef', 'taxNumber', 'internalRiskNotes'],
  Order: ['internalFraudScore', 'providerRawWebhook'],
  User: ['passwordHash', 'mfaSecretEncrypted', 'mfaBackupCodesHash'],
} as const;
