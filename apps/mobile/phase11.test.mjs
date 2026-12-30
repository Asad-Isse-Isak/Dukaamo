import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const appRoot = import.meta.dirname;

test('mobile app exposes wholesale discovery, supplier storefront with bulk quantity quoting and RFQ submission', () => {
  const directory = fs.readFileSync(path.join(appRoot, 'app/wholesale/index.tsx'), 'utf8');
  assert.match(directory, /listWholesaleSuppliers/);
  assert.match(directory, /wholesaleMarketplace/);

  const storefront = fs.readFileSync(path.join(appRoot, 'app/wholesale/[slug].tsx'), 'utf8');
  assert.match(storefront, /getWholesaleSupplier/);
  assert.match(storefront, /listSupplierProducts/);
  assert.match(storefront, /quoteProduct/);
  assert.match(storefront, /createRfq/);
  assert.match(storefront, /MobileDrawer/);

  const buyerRfqs = fs.readFileSync(path.join(appRoot, 'app/account/rfqs.tsx'), 'utf8');
  assert.match(buyerRfqs, /listBuyerRfqs/);
  assert.match(buyerRfqs, /decideQuotation/);
});
