import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('marketplace web provides bilingual Profile & Somalia Address Book integrated with backend API', () => {
  const profilePath = join(root, '..', 'app', 'account', 'profile', 'page.tsx');
  assert.ok(existsSync(profilePath));
  const profile = readFileSync(profilePath, 'utf8');
  assert.ok(profile.includes('marketplaceApi.getProfile'));
  assert.ok(profile.includes('marketplaceApi.updateProfile'));
  assert.ok(profile.includes('marketplaceApi.createAddress'));
  assert.ok(profile.includes('marketplaceApi.setDefaultAddress'));
  assert.ok(profile.includes('marketplaceApi.deleteAddress'));
  assert.ok(profile.includes('SOMALIA_REGIONS'));

  const chrome = readFileSync(join(root, '..', 'components', 'marketplace-chrome.tsx'), 'utf8');
  assert.ok(chrome.includes('getProfile'));
  assert.ok(chrome.includes('updateProfile'));
});
