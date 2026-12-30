import assert from 'node:assert/strict';
import test from 'node:test';

test('admin web package identity', () => {
  assert.equal(process.env.npm_package_name ?? '@dukaamo/admin-web', '@dukaamo/admin-web');
});
