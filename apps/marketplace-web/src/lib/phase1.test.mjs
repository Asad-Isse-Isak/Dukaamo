import assert from 'node:assert/strict';
import test from 'node:test';

test('customer web package identity', () => {
  assert.equal(process.env.npm_package_name ?? '@dukaamo/marketplace-web', '@dukaamo/marketplace-web');
});
