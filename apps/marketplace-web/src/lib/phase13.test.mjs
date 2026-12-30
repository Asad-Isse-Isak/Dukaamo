import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web exposes cart and wishlist management backed by the API', () => {
  const cart = fs.readFileSync(path.join(srcDir, 'app/cart/page.tsx'), 'utf8');
  assert.match(cart, /getCart/);
  assert.match(cart, /updateCartItem/);
  assert.match(cart, /removeCartItem/);
  assert.match(cart, /clearCart/);
  assert.match(cart, /useRequireAuth/);
  assert.match(cart, /cartHasIssues/);
  assert.match(cart, /checkoutLabel/);
  assert.match(cart, /ISSUE_LABEL_KEYS/);

  const wishlist = fs.readFileSync(path.join(srcDir, 'app/wishlist/page.tsx'), 'utf8');
  assert.match(wishlist, /getWishlist/);
  assert.match(wishlist, /removeWishlistItem/);
  assert.match(wishlist, /addCartItem/);
  assert.match(wishlist, /moveToCart/);

  const detail = fs.readFileSync(path.join(srcDir, 'app/products/[slug]/page.tsx'), 'utf8');
  assert.match(detail, /addCartItem/);
  assert.match(detail, /addWishlistItem/);
  assert.match(detail, /auth\/login\?next=/);

  const chrome = fs.readFileSync(path.join(srcDir, 'components/marketplace-chrome.tsx'), 'utf8');
  assert.match(chrome, /\/cart/);
  assert.match(chrome, /\/wishlist/);
});
