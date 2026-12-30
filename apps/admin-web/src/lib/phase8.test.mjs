import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('admin web includes verified business visibility governance guarded by sellers.verify', () => {
  const sellersSrc = readFileSync(join(root, '..', 'app', 'sellers', 'page.tsx'), 'utf8');
  assert.ok(sellersSrc.includes('adminListBusinesses'));
  assert.ok(sellersSrc.includes('adminUpdateBusinessVisibility'));
  assert.ok(sellersSrc.includes("hasPermission(access, 'sellers.verify')"));
});
