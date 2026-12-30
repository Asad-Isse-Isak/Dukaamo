import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const appRoot = import.meta.dirname;

test('mobile app provides catalog browsing, product details and category discovery screens', () => {
  const browse = fs.readFileSync(path.join(appRoot, 'app/products.tsx'), 'utf8');
  assert.match(browse, /listCatalogProducts/);
  assert.match(browse, /MobileFilterChips/);

  const detail = fs.readFileSync(path.join(appRoot, 'app/products/[slug].tsx'), 'utf8');
  assert.match(detail, /getCatalogProduct/);
  assert.match(detail, /MobileBreadcrumbs/);

  const categories = fs.readFileSync(path.join(appRoot, 'app/categories.tsx'), 'utf8');
  assert.match(categories, /listCatalogCategories/);
});
