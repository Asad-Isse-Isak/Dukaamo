import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('admin web ledger console exposes double-entry accounts, journals and escrow settlement', () => {
  const ledger = fs.readFileSync(path.join(srcDir, 'app/ledger/page.tsx'), 'utf8');
  assert.match(ledger, /listLedgerAccounts/);
  assert.match(ledger, /listLedgerTransactions/);
  assert.match(ledger, /getLedgerTransaction/);
  assert.match(ledger, /listEscrowRecords/);
  assert.match(ledger, /getEscrowEligibility/);
  assert.match(ledger, /flagEscrowDispute/);
  assert.match(ledger, /ledger\.read/);
  assert.match(ledger, /payments\.manage/);
  assert.match(ledger, /adminLedgerTitle/);
  assert.match(ledger, /adminOnlyLedger/);
  assert.match(ledger, /LEDGER_ACCOUNT_TYPE_KEY/);
  assert.match(ledger, /ESCROW_RECORD_STATUS_KEY/);
  assert.match(ledger, /escrowRecordBadgeClass/);

  const status = fs.readFileSync(path.join(srcDir, 'lib/ledger-status.ts'), 'utf8');
  assert.match(status, /LEDGER_ACCOUNT_TYPE_KEY/);
  assert.match(status, /LEDGER_REFERENCE_TYPE_KEY/);
  assert.match(status, /ESCROW_RECORD_STATUS_KEY/);
  assert.match(status, /LEDGER_DIRECTION_KEY/);
  assert.match(status, /escrowRecordBadgeClass/);

  const home = fs.readFileSync(path.join(srcDir, 'app/page.tsx'), 'utf8');
  assert.match(home, /'\/ledger'/);
  assert.match(home, /ledger\.read/);
});
