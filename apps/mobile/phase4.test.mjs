import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('mobile app uses expo-secure-store and shared customer/seller auth screens (no admin mobile UI)', () => {
  const authClient = readFileSync(join(root, 'lib', 'auth-client.ts'), 'utf8');
  assert.ok(authClient.includes("from 'expo-secure-store'"));
  assert.ok(authClient.includes('SecureStore.getItemAsync'));
  assert.ok(authClient.includes('SecureStore.setItemAsync'));

  for (const screen of [
    ['app', 'auth', 'login.tsx'],
    ['app', 'auth', 'register.tsx'],
    ['app', 'auth', 'verify.tsx'],
    ['app', 'auth', 'forgot-password.tsx'],
    ['app', 'account', 'security.tsx'],
  ]) {
    assert.ok(existsSync(join(root, ...screen)), `missing screen ${screen.join('/')}`);
  }
  assert.equal(existsSync(join(root, 'app', 'admin')), false);
});
