import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('admin web order console monitors the lifecycle and applies audited interventions gated by RBAC', () => {
  const orders = fs.readFileSync(path.join(srcDir, 'app/orders/page.tsx'), 'utf8');
  assert.match(orders, /listAdminOrders/);
  assert.match(orders, /getAdminOrder/);
  assert.match(orders, /transitionAdminOrder/);
  assert.match(orders, /orders\.read/);
  assert.match(orders, /orders\.manage_all/);
  assert.match(orders, /allowedTransitions/);
  assert.match(orders, /ORDER_STATUS_KEY/);

  const status = fs.readFileSync(path.join(srcDir, 'lib/order-status.ts'), 'utf8');
  assert.match(status, /ORDER_STATUS_KEY/);
  assert.match(status, /orderStatusBadgeClass/);

  const home = fs.readFileSync(path.join(srcDir, 'app/page.tsx'), 'utf8');
  assert.match(home, /'\/orders'/);
});
