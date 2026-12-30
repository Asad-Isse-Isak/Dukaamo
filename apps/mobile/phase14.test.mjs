import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const appRoot = import.meta.dirname;

test('mobile app exposes checkout and order management backed by the API', () => {
  const checkout = fs.readFileSync(path.join(appRoot, 'app/checkout.tsx'), 'utf8');
  assert.match(checkout, /getCart/);
  assert.match(checkout, /listAddresses/);
  assert.match(checkout, /checkoutCart/);
  assert.match(checkout, /MobileSelectField/);
  assert.match(checkout, /MobileTextField/);
  assert.match(checkout, /\/auth\/login/);

  const list = fs.readFileSync(path.join(appRoot, 'app/orders/index.tsx'), 'utf8');
  assert.match(list, /listMyOrders/);
  assert.match(list, /ORDER_STATUS_KEY/);
  assert.match(list, /MobileBottomNav/);
  assert.match(list, /\/auth\/login/);

  const detail = fs.readFileSync(path.join(appRoot, 'app/orders/[id].tsx'), 'utf8');
  assert.match(detail, /getMyOrder/);
  assert.match(detail, /cancelMyOrder/);
  assert.match(detail, /confirmOrderDelivery/);
  assert.match(detail, /MobileConfirmDialog/);
  assert.match(detail, /allowedTransitions/);

  const status = fs.readFileSync(path.join(appRoot, 'lib/order-status.ts'), 'utf8');
  assert.match(status, /ORDER_STATUS_KEY/);
  assert.match(status, /SELLER_TARGETS/);
  assert.match(status, /sellerTargets/);

  const cart = fs.readFileSync(path.join(appRoot, 'app/cart.tsx'), 'utf8');
  assert.match(cart, /\/orders/);
  assert.match(cart, /\/checkout/);
});
