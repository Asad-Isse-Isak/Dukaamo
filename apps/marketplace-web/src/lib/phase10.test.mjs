import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web exposes seller product management, buyer browse, product detail and category discovery', () => {
  const sellerProducts = fs.readFileSync(path.join(srcDir, 'app/seller/products/page.tsx'), 'utf8');
  assert.match(sellerProducts, /createSellerProduct/);
  assert.match(sellerProducts, /updateSellerProduct/);
  assert.match(sellerProducts, /listSellerProducts/);
  assert.match(sellerProducts, /uploadFileToCloudinary/);
  assert.match(sellerProducts, /PRODUCT_IMAGE/);
  assert.match(sellerProducts, /products\.write/);

  const browse = fs.readFileSync(path.join(srcDir, 'app/products/page.tsx'), 'utf8');
  assert.match(browse, /listCatalogProducts/);
  assert.match(browse, /sortBy/);

  const detail = fs.readFileSync(path.join(srcDir, 'app/products/[slug]/page.tsx'), 'utf8');
  assert.match(detail, /getCatalogProduct/);
  assert.match(detail, /variants/);

  const categories = fs.readFileSync(path.join(srcDir, 'app/categories/page.tsx'), 'utf8');
  assert.match(categories, /listCatalogCategories/);

  const client = fs.readFileSync(path.join(srcDir, 'lib/auth-client.ts'), 'utf8');
  assert.match(client, /marketplaceApi/);
});
