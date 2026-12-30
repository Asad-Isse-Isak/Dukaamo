import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('marketplace seller center checks real RBAC permissions via getMyAccess and hasPermission', () => {
  // Session + access are resolved by the shared client guard, which performs the
  // real getMyAccess lookup (and transparently refreshes a still-valid 7-day session).
  const guard = readFileSync(join(root, 'use-require-auth.ts'), 'utf8');
  assert.ok(guard.includes('getMyAccess'));

  const seller = readFileSync(join(root, '..', 'app', 'seller', 'page.tsx'), 'utf8');
  assert.ok(seller.includes('useRequireAuth'));
  assert.ok(seller.includes("hasPermission(access, 'seller_center.access')"));
  assert.ok(seller.includes('accessDeniedTitle'));

  const security = readFileSync(join(root, '..', 'app', 'account', 'security', 'page.tsx'), 'utf8');
  assert.ok(security.includes('useRequireAuth'));
  assert.ok(security.includes('access.roles'));
});
