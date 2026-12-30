import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const appRoot = import.meta.dirname;

test('mobile app exposes cart and wishlist management backed by the API', () => {
  const cart = fs.readFileSync(path.join(appRoot, 'app/cart.tsx'), 'utf8');
  assert.match(cart, /getCart/);
  assert.match(cart, /updateCartItem/);
  assert.match(cart, /removeCartItem/);
  assert.match(cart, /clearCart/);
  assert.match(cart, /MobileBottomNav/);
  assert.match(cart, /cartHasIssues/);
  assert.match(cart, /ISSUE_LABEL_KEYS/);
  assert.match(cart, /\/auth\/login/);

  const wishlist = fs.readFileSync(path.join(appRoot, 'app/wishlist.tsx'), 'utf8');
  assert.match(wishlist, /getWishlist/);
  assert.match(wishlist, /removeWishlistItem/);
  assert.match(wishlist, /addCartItem/);
  assert.match(wishlist, /moveToCart/);

  const detail = fs.readFileSync(path.join(appRoot, 'app/products/[slug].tsx'), 'utf8');
  assert.match(detail, /addCartItem/);
  assert.match(detail, /addWishlistItem/);
  assert.match(detail, /auth\/login/);

  const home = fs.readFileSync(path.join(appRoot, 'app/index.tsx'), 'utf8');
  assert.match(home, /\/cart/);
  assert.match(home, /\/wishlist/);
});
