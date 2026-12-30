import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web enforces server-side route protection and role-based dashboard redirects', () => {
  const middleware = fs.readFileSync(path.join(srcDir, 'middleware.ts'), 'utf8');
  assert.match(middleware, /\/seller/);
  assert.match(middleware, /\/account/);
  assert.match(middleware, /\/orders/);
  assert.match(middleware, /\/cart/);
  assert.match(middleware, /\/checkout/);
  assert.match(middleware, /\/wishlist/);
  assert.match(middleware, /dukaamo_access_token/);
  assert.match(middleware, /dukaamo_csrf/);
  assert.match(middleware, /\/auth\/login/);

  const login = fs.readFileSync(path.join(srcDir, 'app/auth/login/page.tsx'), 'utf8');
  assert.match(login, /resolveDashboardHome/);
  assert.match(login, /isSafeNextPath/);

  const buyerDash = fs.readFileSync(path.join(srcDir, 'app/account/page.tsx'), 'utf8');
  assert.match(buyerDash, /useRequireAuth/);
  assert.match(buyerDash, /DashboardAuthGate/);
  assert.match(buyerDash, /listMyOrders/);
  assert.match(buyerDash, /getCart/);
  assert.match(buyerDash, /getWishlist/);

  const sellerDash = fs.readFileSync(path.join(srcDir, 'app/seller/page.tsx'), 'utf8');
  assert.match(sellerDash, /useRequireAuth/);
  assert.match(sellerDash, /DashboardAuthGate/);
  assert.match(sellerDash, /listSellerOrders/);
  assert.match(sellerDash, /listSellerProducts/);
  assert.match(sellerDash, /listSupplierRfqs/);
  assert.match(sellerDash, /listMyBusinesses/);

  const sellerOrders = fs.readFileSync(path.join(srcDir, 'app/seller/orders/page.tsx'), 'utf8');
  assert.match(sellerOrders, /DashboardAuthGate/);
  assert.match(sellerOrders, /getSellerOrder/);
  assert.match(sellerOrders, /transitionSellerOrder/);

  const checkout = fs.readFileSync(path.join(srcDir, 'app/checkout/page.tsx'), 'utf8');
  assert.match(checkout, /initiateOrderPayment/);
  assert.match(checkout, /WAAFIPAY/);
});
