import { subject } from '@casl/ability';
import { CaslAbilityFactory } from './casl-ability.factory';

describe('CaslAbilityFactory ownership & least-privilege invariants', () => {
  const factory = new CaslAbilityFactory();

  it('scopes customer orders to buyerId and denies SellerCenter and AdminPortal', () => {
    const ability = factory.createForAccess({
      userId: 'cust-1',
      accountType: 'CUSTOMER',
      portal: 'marketplace',
      roles: ['CUSTOMER'],
      permissions: ['profile.read', 'profile.update', 'orders.read', 'orders.create'],
      businessScopes: {},
      canAccessSellerCenter: false,
      canAccessAdminPortal: false,
    });

    expect(ability.can('read', subject('Order', { buyerId: 'cust-1' }))).toBe(true);
    expect(ability.can('read', subject('Order', { buyerId: 'cust-2' }))).toBe(false);
    expect(ability.can('access', 'SellerCenter')).toBe(false);
    expect(ability.can('access', 'AdminPortal')).toBe(false);
    expect(ability.can('manage', 'Role')).toBe(false);
  });

  it('scopes seller & seller staff strictly to assigned businessIds and blocks self-approval of withdrawals', () => {
    const ability = factory.createForAccess({
      userId: 'seller-1',
      accountType: 'SELLER',
      portal: 'marketplace',
      roles: ['SELLER_OWNER'],
      permissions: [
        'seller_center.access',
        'shops.manage',
        'products.read',
        'products.write',
        'orders.read',
        'orders.fulfill',
        'withdrawals.request',
      ],
      businessScopes: {
        'biz-1': ['products.read', 'products.write', 'orders.fulfill', 'withdrawals.request'],
      },
      canAccessSellerCenter: true,
      canAccessAdminPortal: false,
    });

    expect(ability.can('access', 'SellerCenter')).toBe(true);
    expect(ability.can('update', subject('Product', { businessId: 'biz-1' }))).toBe(true);
    expect(ability.can('update', subject('Product', { businessId: 'biz-other' }))).toBe(false);
    expect(ability.can('fulfill', subject('Order', { businessId: 'biz-other' }))).toBe(false);
    expect(ability.can('request', subject('Withdrawal', { businessId: 'biz-1' }))).toBe(true);
    expect(ability.can('approve', subject('Withdrawal', { requesterId: 'seller-1' }))).toBe(false);
  });

  it('enforces least-privilege separation between Finance Admin and Marketing Admin', () => {
    const financeAbility = factory.createForAccess({
      userId: 'fin-1',
      accountType: 'ADMIN',
      portal: 'admin',
      roles: ['FINANCE_ADMIN'],
      permissions: [
        'admin_portal.access',
        'ledger.read',
        'payments.reconcile',
        'withdrawals.approve',
        'commissions.manage',
      ],
      businessScopes: {},
      canAccessSellerCenter: false,
      canAccessAdminPortal: true,
    });

    expect(financeAbility.can('access', 'AdminPortal')).toBe(true);
    expect(financeAbility.can('approve', subject('Withdrawal', { requesterId: 'seller-1' }))).toBe(true);
    expect(financeAbility.can('approve', subject('Withdrawal', { requesterId: 'fin-1' }))).toBe(false);
    expect(financeAbility.can('manage', 'Role')).toBe(false);
    expect(financeAbility.can('manage', 'AdCampaign')).toBe(false);

    const marketingAbility = factory.createForAccess({
      userId: 'mkt-1',
      accountType: 'ADMIN',
      portal: 'admin',
      roles: ['MARKETING_ADMIN'],
      permissions: ['admin_portal.access', 'ads.manage', 'promotions.manage'],
      businessScopes: {},
      canAccessSellerCenter: false,
      canAccessAdminPortal: true,
    });

    expect(marketingAbility.can('manage', 'AdCampaign')).toBe(true);
    expect(marketingAbility.can('approve', 'Withdrawal')).toBe(false);
    expect(marketingAbility.can('read', 'Ledger')).toBe(false);
    expect(marketingAbility.can('manage', 'Role')).toBe(false);
  });
});
