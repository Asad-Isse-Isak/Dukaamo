import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('mobile seller and security screens check RBAC access and keep admin absent from mobile', () => {
  const seller = readFileSync(join(root, 'app', 'seller.tsx'), 'utf8');
  assert.ok(seller.includes('getMyAccess'));
  assert.ok(seller.includes("hasPermission(access, 'seller_center.access')"));
  assert.ok(seller.includes('accessDeniedTitle'));

  const security = readFileSync(join(root, 'app', 'account', 'security.tsx'), 'utf8');
  assert.ok(security.includes('getMyAccess'));
  assert.equal(existsSync(join(root, 'app', 'roles.tsx')), false);
});
