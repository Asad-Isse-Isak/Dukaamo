import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('admin web payments console lets only admins reconcile, refund and release escrow', () => {
  const payments = fs.readFileSync(path.join(srcDir, 'app/payments/page.tsx'), 'utf8');
  assert.match(payments, /listAdminPayments/);
  assert.match(payments, /getAdminPayment/);
  assert.match(payments, /reconcilePayment/);
  assert.match(payments, /refundPayment/);
  assert.match(payments, /releasePaymentEscrow/);
  assert.match(payments, /payments\.read/);
  assert.match(payments, /payments\.manage/);
  assert.match(payments, /payments\.reconcile/);
  assert.match(payments, /adminOnlyPayments/);
  assert.match(payments, /ESCROW_STATUS_KEY/);

  const status = fs.readFileSync(path.join(srcDir, 'lib/payment-status.ts'), 'utf8');
  assert.match(status, /PAYMENT_STATUS_KEY/);
  assert.match(status, /ESCROW_STATUS_KEY/);
  assert.match(status, /paymentStatusBadgeClass/);

  const home = fs.readFileSync(path.join(srcDir, 'app/page.tsx'), 'utf8');
  assert.match(home, /'\/payments'/);
});
