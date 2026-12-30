import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('admin web enforces sellers.verify permission on Seller Verification Queue', () => {
  const sellersPath = join(root, '..', 'app', 'sellers', 'page.tsx');
  assert.ok(existsSync(sellersPath));
  const sellers = readFileSync(sellersPath, 'utf8');
  assert.ok(sellers.includes('adminListSellerApplications'));
  assert.ok(sellers.includes('adminReviewSellerApplication'));
  assert.ok(sellers.includes("hasPermission(access, 'sellers.verify')"));
});
