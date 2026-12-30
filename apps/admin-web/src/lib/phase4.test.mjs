import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('admin web enforces isolated admin login with mandatory MFA and no public signup', () => {
  const loginPath = join(root, '..', 'app', 'login', 'page.tsx');
  assert.ok(existsSync(loginPath));
  const login = readFileSync(loginPath, 'utf8');
  assert.ok(login.includes('adminApi.adminLogin'));
  assert.ok(login.includes('adminApi.verifyAdminMfa'));
  assert.ok(!login.includes('/auth/register'));
  assert.ok(!login.includes('localStorage'));
});
