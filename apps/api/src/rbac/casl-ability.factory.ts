import { AbilityBuilder, createMongoAbility, type MongoAbility } from '@casl/ability';
import { Injectable } from '@nestjs/common';
import type { AccessControlSummary } from '@dukaamo/types';

export type AppAction =
  | 'manage'
  | 'read'
  | 'create'
  | 'update'
  | 'delete'
  | 'fulfill'
  | 'moderate'
  | 'verify'
  | 'approve'
  | 'request'
  | 'respond'
  | 'reconcile'
  | 'resolve'
  | 'access';

export type AppSubject =
  | 'all'
  | 'User'
  | 'Session'
  | 'Address'
  | 'UserPreference'
  | 'SellerApplication'
  | 'BusinessDocument'
  | 'Business'
  | 'ShopProfile'
  | 'RestaurantProfile'
  | 'MediaAsset'
  | 'Product'
  | 'ProductVariant'
  | 'ProductImage'
  | 'Category'
  | 'Brand'
  | 'RfqRequest'
  | 'RfqQuotation'
  | 'Order'
  | 'Payment'
  | 'PaymentAttempt'
  | 'PaymentWebhookEvent'
  | 'Cart'
  | 'Wishlist'
  | 'Wallet'
  | 'Withdrawal'
  | 'Ledger'
  | 'Commission'
  | 'AdCampaign'
  | 'Promotion'
  | 'Dispute'
  | 'AuditLog'
  | 'Role'
  | 'Permission'
  | 'PlatformSetting'
  | 'SellerCenter'
  | 'AdminPortal'
  | Record<string, unknown>;

export type AppAbility = MongoAbility<[AppAction, AppSubject]>;

@Injectable()
export class CaslAbilityFactory {
  createForAccess(access: AccessControlSummary): AppAbility {
    const { can, cannot, build } = new AbilityBuilder<AppAbility>(createMongoAbility);
    const perms = new Set(access.permissions);
    const ownedBusinessIds = Object.keys(access.businessScopes);

    // Self-ownership invariants
    can('read', 'User', { id: access.userId });
    can('update', 'User', { id: access.userId });
    can('manage', 'Session', { userId: access.userId });
    can('manage', 'Address', { userId: access.userId });
    can('manage', 'UserPreference', { userId: access.userId });
    can('manage', 'MediaAsset', { ownerUserId: access.userId });
    if (access.portal === 'marketplace') {
      can('create', 'SellerApplication', { applicantUserId: access.userId });
      can('read', 'SellerApplication', { applicantUserId: access.userId });
      can('update', 'SellerApplication', { applicantUserId: access.userId });
      can('manage', 'BusinessDocument', { uploadedByUserId: access.userId });
    }

    // Customer & buyer order ownership
    if (perms.has('orders.create')) {
      can('create', 'Order', { buyerId: access.userId });
      // Buyers may cancel or confirm delivery on their own orders; the service
      // restricts which target statuses are reachable.
      can('update', 'Order', { buyerId: access.userId });
    }
    if (perms.has('orders.read')) {
      if (perms.has('orders.manage_all') || perms.has('admin_portal.access')) {
        can('read', 'Order');
      } else {
        can('read', 'Order', { buyerId: access.userId });
        if (ownedBusinessIds.length > 0) {
          can('read', 'Order', { businessId: { $in: ownedBusinessIds } });
        }
      }
      // Phase 15 — buyers may view the payment record attached to their own order.
      can('read', 'Payment', { buyerId: access.userId });
    }
    if (perms.has('orders.create')) {
      can('create', 'Payment', { buyerId: access.userId });
    }

    // Phase 13 — personal cart & wishlist ownership (never cross-user)
    if (perms.has('cart.manage')) {
      can('manage', 'Cart', { userId: access.userId });
    }
    if (perms.has('wishlist.manage')) {
      can('manage', 'Wishlist', { userId: access.userId });
    }

    // Wholesale RFQ ownership: buyers own the requests and quotations they raised.
    if (perms.has('quotes.request')) {
      can('create', 'RfqRequest', { buyerUserId: access.userId });
    }
    if (perms.has('quotes.read')) {
      can('read', 'RfqRequest', { buyerUserId: access.userId });
      can('read', 'RfqQuotation', { buyerUserId: access.userId });
      can('update', 'RfqRequest', { buyerUserId: access.userId });
      can('update', 'RfqQuotation', { buyerUserId: access.userId });
    }

    // Seller & staff business-scoped permissions (never cross-business)
    if (ownedBusinessIds.length > 0) {
      if (perms.has('shops.manage')) {
        can('manage', 'Business', { id: { $in: ownedBusinessIds } });
        can('manage', 'ShopProfile', { businessId: { $in: ownedBusinessIds } });
        can('manage', 'RestaurantProfile', { businessId: { $in: ownedBusinessIds } });
      }
      if (perms.has('seller_center.access')) {
        can('read', 'Business', { id: { $in: ownedBusinessIds } });
      }
      if (perms.has('products.read')) {
        can('read', 'Product', { businessId: { $in: ownedBusinessIds } });
      }
      if (perms.has('products.write')) {
        can('create', 'Product', { businessId: { $in: ownedBusinessIds } });
        can('update', 'Product', { businessId: { $in: ownedBusinessIds } });
        can('delete', 'Product', { businessId: { $in: ownedBusinessIds } });
      }
      if (perms.has('quotes.read')) {
        can('read', 'RfqRequest', { supplierBusinessId: { $in: ownedBusinessIds } });
        can('read', 'RfqQuotation', { supplierBusinessId: { $in: ownedBusinessIds } });
      }
      if (perms.has('quotes.respond')) {
        can('respond', 'RfqRequest', { supplierBusinessId: { $in: ownedBusinessIds } });
        can('create', 'RfqQuotation', { supplierBusinessId: { $in: ownedBusinessIds } });
        can('update', 'RfqQuotation', { supplierBusinessId: { $in: ownedBusinessIds } });
      }
      if (perms.has('orders.fulfill')) {
        can('fulfill', 'Order', { businessId: { $in: ownedBusinessIds } });
      }
      if (perms.has('wallet.read')) {
        can('read', 'Wallet', { businessId: { $in: ownedBusinessIds } });
      }
      if (perms.has('withdrawals.request')) {
        can('request', 'Withdrawal', { businessId: { $in: ownedBusinessIds } });
      }
    } else if (access.accountType === 'SELLER' && perms.has('seller_center.access')) {
      // Newly registered sellers pre-business verification can manage draft resources owned by userId
      can('create', 'Business', { ownerId: access.userId });
      can('read', 'Business', { ownerId: access.userId });
      can('update', 'Business', { ownerId: access.userId });
    }

    if (perms.has('seller_center.access') && access.portal === 'marketplace') {
      can('access', 'SellerCenter');
    }

    // Platform & Admin scoped permissions (never granted outside ADMIN accounts + admin portal)
    if (access.accountType === 'ADMIN' && access.portal === 'admin') {
      if (perms.has('admin_portal.access')) {
        can('access', 'AdminPortal');
      }
      if (perms.has('sellers.verify')) {
        can('verify', 'Business');
        can('verify', 'SellerApplication');
        can('read', 'SellerApplication');
        can('read', 'BusinessDocument');
        can('read', 'MediaAsset', { purpose: 'KYC_DOCUMENT' });
        can('read', 'Business', ['id', 'ownerId', 'status', 'kycDocumentRef']);
      }
      if (perms.has('products.moderate')) {
        can('moderate', 'Product');
        can('read', 'Product');
      }
      if (perms.has('categories.manage')) {
        can('manage', 'Category');
      }
      if (perms.has('brands.manage')) {
        can('manage', 'Brand');
      }
      if (perms.has('orders.manage_all')) {
        can('manage', 'Order');
      }
      if (perms.has('ledger.read')) {
        can('read', 'Ledger');
      }
      if (perms.has('payments.reconcile')) {
        can('reconcile', 'Ledger');
        can('reconcile', 'Payment');
        can('read', 'Payment');
      }
      if (perms.has('payments.read')) {
        can('read', 'Payment');
        can('read', 'PaymentAttempt');
        can('read', 'PaymentWebhookEvent');
      }
      if (perms.has('payments.manage')) {
        can('manage', 'Payment');
        can('read', 'Payment');
        can('read', 'PaymentAttempt');
        can('read', 'PaymentWebhookEvent');
      }
      if (perms.has('withdrawals.approve')) {
        can('approve', 'Withdrawal');
        can('read', 'Withdrawal');
      }
      if (perms.has('commissions.manage')) {
        can('manage', 'Commission');
      }
      if (perms.has('ads.manage')) {
        can('manage', 'AdCampaign');
      }
      if (perms.has('promotions.manage')) {
        can('manage', 'Promotion');
      }
      if (perms.has('disputes.resolve')) {
        can('resolve', 'Dispute');
      }
      if (perms.has('audit_logs.read')) {
        can('read', 'AuditLog');
      }
      if (perms.has('roles.manage')) {
        can('manage', 'Role');
        can('manage', 'Permission');
      }
      if (perms.has('users.manage')) {
        can('manage', 'User');
      }
      if (perms.has('platform.settings.write')) {
        can('manage', 'PlatformSetting');
      }
    }

    // Explicit security guardrails: sellers cannot approve own withdrawals; non-admins cannot manage RBAC
    cannot('approve', 'Withdrawal', { requesterId: access.userId });
    if (access.accountType !== 'ADMIN') {
      cannot('manage', 'Role');
      cannot('manage', 'Permission');
      cannot('access', 'AdminPortal');
      // Phase 15 — only admins manage payment state, escrow release and refunds.
      // Buyers keep the scoped `create`/`read` on their own Payment (granted
      // above); `manage`/`reconcile` and attempt/webhook reads stay admin-only.
      cannot('update', 'Payment');
      cannot('delete', 'Payment');
      cannot('reconcile', 'Payment');
      cannot('read', 'PaymentAttempt');
      cannot('read', 'PaymentWebhookEvent');
    }

    return build();
  }
}
