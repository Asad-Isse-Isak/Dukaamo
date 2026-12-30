import assert from 'node:assert/strict';
import test from 'node:test';
import { API_PREFIX, getAppDisplayName } from './index.ts';

test('API prefix is versioned', () => {
  assert.equal(API_PREFIX, '/api/v1');
});

test('app display names include DUKAAMO', () => {
  assert.match(getAppDisplayName('admin'), /DUKAAMO/);
  assert.match(getAppDisplayName('seller'), /Seller Center/);
});

test('customers and sellers share web and mobile clients', async () => {
  const { getClientApplicationName, hasPermission, hasAnyPermission, SOMALIA_REGIONS } = await import('./index.ts');
  assert.match(getClientApplicationName('marketplace-web'), /DUKAAMO Web/);
  assert.match(getClientApplicationName('marketplace-mobile'), /Mobile/);
  assert.match(getClientApplicationName('admin-web'), /Super Admin/);

  const access = { permissions: ['orders.read', 'products.write'] };
  assert.equal(hasPermission(access, 'orders.read'), true);
  assert.equal(hasPermission(access, 'roles.manage'), false);
  assert.equal(hasAnyPermission(access, ['roles.manage', 'products.write']), true);
  assert.equal(hasAnyPermission(null, ['orders.read']), false);
  assert.ok(SOMALIA_REGIONS.some((r) => r.cities.includes('Mogadishu')));
  assert.ok(SOMALIA_REGIONS.some((r) => r.cities.includes('Hargeisa')));
});
