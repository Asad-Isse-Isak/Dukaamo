import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('marketplace web uses @dukaamo/ui and @dukaamo/shared bilingual tokens', () => {
  const home = readFileSync(join(root, '..', 'app', 'page.tsx'), 'utf8');
  const chrome = readFileSync(join(root, '..', 'components', 'marketplace-chrome.tsx'), 'utf8');
  assert.ok(home.includes("from '@dukaamo/ui'"));
  assert.ok(chrome.includes("from '@dukaamo/shared'"));
  assert.ok(home.includes('Suuqaaga, Doorashadaada'));
  assert.ok(chrome.includes('SearchBar'));
  assert.ok(chrome.includes('NAV_LINKS'));
  assert.ok(chrome.includes('dk-nav'));
});

test('seller center uses shared Sidebar inside marketplace-web', () => {
  const seller = readFileSync(join(root, '..', 'app', 'seller', 'page.tsx'), 'utf8');
  assert.ok(seller.includes('Sidebar'));
  assert.ok(seller.includes('VerifiedBadge'));
  assert.ok(seller.includes('KpiCard'));
});
