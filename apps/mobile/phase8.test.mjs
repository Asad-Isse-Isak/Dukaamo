import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('mobile app includes verified Shops & Restaurants directory and Seller Shop editor without admin views', () => {
  const dirPath = join(root, 'app', 'shops', 'index.tsx');
  const sellerShopPath = join(root, 'app', 'seller', 'shop.tsx');

  assert.ok(existsSync(dirPath));
  assert.ok(existsSync(sellerShopPath));
  assert.equal(existsSync(join(root, 'app', 'admin')), false);

  const dirSrc = readFileSync(dirPath, 'utf8');
  const sellerShopSrc = readFileSync(sellerShopPath, 'utf8');

  assert.ok(dirSrc.includes('listPublicShops'));
  assert.ok(dirSrc.includes('listPublicRestaurants'));
  assert.ok(sellerShopSrc.includes('upsertMyShopProfile'));
  assert.ok(sellerShopSrc.includes('upsertMyRestaurantProfile'));
});
