import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web exposes checkout, buyer orders and seller fulfillment backed by the API', () => {
  const checkout = fs.readFileSync(path.join(srcDir, 'app/checkout/page.tsx'), 'utf8');
  assert.match(checkout, /checkoutCart/);
  assert.match(checkout, /listAddresses/);
  assert.match(checkout, /getCart/);
  assert.match(checkout, /useRequireAuth/);
  assert.match(checkout, /deliveryAddressId/);
  assert.match(checkout, /placeOrder/);

  const orders = fs.readFileSync(path.join(srcDir, 'app/orders/page.tsx'), 'utf8');
  assert.match(orders, /listMyOrders/);
  assert.match(orders, /ORDER_STATUS_KEY/);
  assert.match(orders, /\/orders\/\$\{order\.id\}/);

  const detail = fs.readFileSync(path.join(srcDir, 'app/orders/[id]/page.tsx'), 'utf8');
  assert.match(detail, /getMyOrder/);
  assert.match(detail, /cancelMyOrder/);
  assert.match(detail, /confirmOrderDelivery/);
  assert.match(detail, /allowedTransitions/);

  const sellerOrders = fs.readFileSync(path.join(srcDir, 'app/seller/orders/page.tsx'), 'utf8');
  assert.match(sellerOrders, /listSellerOrders/);
  assert.match(sellerOrders, /transitionSellerOrder/);
  assert.match(sellerOrders, /orders\.fulfill/);
  assert.match(sellerOrders, /sellerOrdersTitle/);

  const cart = fs.readFileSync(path.join(srcDir, 'app/cart/page.tsx'), 'utf8');
  assert.match(cart, /href="\/checkout"/);
  assert.match(cart, /href="\/orders"/);
});
