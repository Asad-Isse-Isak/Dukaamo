import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('marketplace web includes shared Customer/Seller auth & security pages with CSRF cookie client', () => {
  const client = readFileSync(join(root, 'auth-client.ts'), 'utf8');
  assert.ok(client.includes('useCookies: true'));
  assert.ok(client.includes("readBrowserCookie('dukaamo_csrf')"));
  assert.ok(!client.includes('localStorage'));

  for (const route of [
    ['auth', 'login', 'page.tsx'],
    ['auth', 'register', 'page.tsx'],
    ['auth', 'verify', 'page.tsx'],
    ['auth', 'forgot-password', 'page.tsx'],
    ['account', 'security', 'page.tsx'],
  ]) {
    assert.ok(existsSync(join(root, '..', 'app', ...route)), `missing route ${route.join('/')}`);
  }

  const register = readFileSync(join(root, '..', 'app', 'auth', 'register', 'page.tsx'), 'utf8');
  assert.ok(register.includes('CUSTOMER'));
  assert.ok(register.includes('SELLER'));
  assert.ok(!register.includes("setAccountType('ADMIN')"));
});
