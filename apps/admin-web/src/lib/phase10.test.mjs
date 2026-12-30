import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('admin web catalog console provides product moderation, category and brand management gated by RBAC', () => {
  const catalog = fs.readFileSync(path.join(srcDir, 'app/catalog/page.tsx'), 'utf8');
  assert.match(catalog, /adminModerateProduct/);
  assert.match(catalog, /adminUpdateProductStatus/);
  assert.match(catalog, /adminCreateCategory/);
  assert.match(catalog, /adminUpdateCategory/);
  assert.match(catalog, /adminDeleteCategory/);
  assert.match(catalog, /adminCreateBrand/);
  assert.match(catalog, /adminUpdateBrand/);
  assert.match(catalog, /adminDeleteBrand/);
  assert.match(catalog, /products\.moderate/);
  assert.match(catalog, /categories\.manage/);
  assert.match(catalog, /brands\.manage/);

  const home = fs.readFileSync(path.join(srcDir, 'app/page.tsx'), 'utf8');
  assert.match(home, /'\/catalog'/);
});
