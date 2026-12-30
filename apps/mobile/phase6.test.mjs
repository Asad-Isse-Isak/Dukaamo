import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('mobile app includes bilingual Profile & Somalia Address Book synced with mobileApi', () => {
  const profilePath = join(root, 'app', 'account', 'profile.tsx');
  assert.ok(existsSync(profilePath));
  const profile = readFileSync(profilePath, 'utf8');
  assert.ok(profile.includes('getProfile'));
  assert.ok(profile.includes('updateProfile'));
  assert.ok(profile.includes('createAddress'));
  assert.ok(profile.includes('setDefaultAddress'));
  assert.ok(profile.includes('deleteAddress'));
  assert.ok(profile.includes('SOMALIA_REGIONS'));

  const home = readFileSync(join(root, 'app', 'index.tsx'), 'utf8');
  assert.ok(home.includes('getProfile'));
  assert.ok(home.includes('updateProfile'));
});
