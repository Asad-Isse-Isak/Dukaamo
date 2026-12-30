import assert from 'node:assert/strict';
import test from 'node:test';
import { colors } from '@dukaamo/design-tokens';
import { buttonClass, buttonVariants } from './button-styles.ts';

test('button variants map to Emerald classes', () => {
  assert.equal(buttonVariants.length, 5);
  assert.equal(buttonClass('primary'), 'dk-btn dk-btn-primary');
  assert.equal(buttonClass('accent'), 'dk-btn dk-btn-accent');
});

test('primary emerald token is unchanged', () => {
  assert.equal(colors.primaryEmerald, '#064E3B');
  assert.equal(colors.accentGreen, '#10B981');
});
