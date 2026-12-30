import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web buyer order page starts a WaafiPay payment and shows escrow state', () => {
  const detail = fs.readFileSync(path.join(srcDir, 'app/orders/[id]/page.tsx'), 'utf8');
  assert.match(detail, /initiateOrderPayment/);
  assert.match(detail, /getOrderPayment/);
  assert.match(detail, /WAAFIPAY/);
  assert.match(detail, /paymentTitle/);
  assert.match(detail, /payNow/);
  assert.match(detail, /PAYMENT_STATUS_KEY/);
  assert.match(detail, /ESCROW_STATUS_KEY/);
  assert.match(detail, /escrowNotice/);

  const status = fs.readFileSync(path.join(srcDir, 'lib/payment-status.ts'), 'utf8');
  assert.match(status, /PAYMENT_STATUS_KEY/);
  assert.match(status, /ESCROW_STATUS_KEY/);
  assert.match(status, /paymentStatusBadgeClass/);
});
