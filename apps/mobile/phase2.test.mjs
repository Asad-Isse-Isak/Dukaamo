import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));

test('mobile UI component library covers complete Phase 2 primitives and icons', () => {
  const ui = readFileSync(join(root, 'components', 'ui.tsx'), 'utf8');
  assert.ok(ui.includes("from '@dukaamo/design-tokens'"));
  assert.ok(ui.includes("from '@dukaamo/shared'"));
  assert.ok(ui.includes("from '@expo/vector-icons'"));
  for (const symbol of [
    'MobileLogo',
    'MobileButton',
    'MobileTextField',
    'MobileSelectField',
    'MobileDateField',
    'MobileUploadField',
    'MobileSearch',
    'MobileProductCard',
    'MobileShopCard',
    'MobileRestaurantCard',
    'MobileKpiCard',
    'MobileBottomNav',
    'MobileBreadcrumbs',
    'MobileFilterChips',
    'MobileTabs',
    'MobileDataTable',
    'MobilePagination',
    'MobileMenu',
    'MobileSkeleton',
    'MobileEmpty',
    'MobileErrorState',
    'MobileToast',
    'MobileDialog',
    'MobileConfirmDialog',
    'MobileDrawer',
  ]) {
    assert.ok(ui.includes(symbol), `missing mobile component ${symbol}`);
  }
});

test('mobile seller screen uses shared design tokens instead of local hardcoded colors', () => {
  const seller = readFileSync(join(root, 'app', 'seller.tsx'), 'utf8');
  assert.ok(seller.includes("from '@dukaamo/design-tokens'"));
  assert.ok(!seller.includes("primary: '#064E3B'"));
});

test('mobile app targets Expo SDK 58 with matching metro-runtime', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.match(pkg.dependencies.expo, /^[~^]?58\./);
  assert.match(pkg.dependencies['@expo/metro-runtime'], /^[~^]?58\./);
  assert.ok(pkg.dependencies['@expo/vector-icons']);
});
