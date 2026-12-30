import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('marketplace web provides verified Shops, Restaurants, and Seller Shop management routes', () => {
  const shopsListPath = join(root, '..', 'app', 'shops', 'page.tsx');
  const shopDetailPath = join(root, '..', 'app', 'shops', '[slug]', 'page.tsx');
  const restListPath = join(root, '..', 'app', 'restaurants', 'page.tsx');
  const restDetailPath = join(root, '..', 'app', 'restaurants', '[slug]', 'page.tsx');
  const sellerShopPath = join(root, '..', 'app', 'seller', 'shop', 'page.tsx');

  for (const p of [shopsListPath, shopDetailPath, restListPath, restDetailPath, sellerShopPath]) {
    assert.ok(existsSync(p), `Missing route file: ${p}`);
  }

  const shopsSrc = readFileSync(shopsListPath, 'utf8');
  const restSrc = readFileSync(restListPath, 'utf8');
  const sellerShopSrc = readFileSync(sellerShopPath, 'utf8');

  assert.ok(shopsSrc.includes('listPublicShops'));
  assert.ok(shopsSrc.includes('ShopCard'));
  assert.ok(restSrc.includes('listPublicRestaurants'));
  assert.ok(restSrc.includes('RestaurantCard'));
  assert.ok(sellerShopSrc.includes("hasPermission(access, 'shops.manage')"));
  assert.ok(sellerShopSrc.includes('upsertMyShopProfile'));
  assert.ok(sellerShopSrc.includes('upsertMyRestaurantProfile'));
});
