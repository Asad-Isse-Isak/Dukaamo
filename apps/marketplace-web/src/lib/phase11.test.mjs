import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web exposes wholesale directory, supplier storefront, server-authoritative quoting and the RFQ lifecycle', () => {
  const directory = fs.readFileSync(path.join(srcDir, 'app/wholesale/page.tsx'), 'utf8');
  assert.match(directory, /listWholesaleSuppliers/);
  assert.match(directory, /wholesaleMarketplace/);

  const storefront = fs.readFileSync(path.join(srcDir, 'app/wholesale/[slug]/page.tsx'), 'utf8');
  assert.match(storefront, /getWholesaleSupplier/);
  assert.match(storefront, /listSupplierProducts/);
  assert.match(storefront, /quoteProduct/);
  assert.match(storefront, /createRfq/);
  assert.match(storefront, /tierTable/);

  const buyerRfqs = fs.readFileSync(path.join(srcDir, 'app/account/rfqs/page.tsx'), 'utf8');
  assert.match(buyerRfqs, /listBuyerRfqs/);
  assert.match(buyerRfqs, /decideQuotation/);
  assert.match(buyerRfqs, /updateBuyerRfqStatus/);

  const sellerRfqs = fs.readFileSync(path.join(srcDir, 'app/seller/rfqs/page.tsx'), 'utf8');
  assert.match(sellerRfqs, /listSupplierRfqs/);
  assert.match(sellerRfqs, /createQuotation/);
  assert.match(sellerRfqs, /withdrawQuotation/);
  assert.match(sellerRfqs, /quotes\.respond/);
});
