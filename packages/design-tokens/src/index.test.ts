import assert from 'node:assert/strict';
import test from 'node:test';
import { brand, breakpoints, colors, cssVariables, radii, shadows, spacing, typography, zIndex } from './index.ts';

test('approved brand palette matches visual source of truth', () => {
  assert.equal(colors.primaryEmerald, '#064E3B');
  assert.equal(colors.accentGreen, '#10B981');
  assert.equal(colors.softMint, '#F0FDF4');
  assert.equal(colors.darkNavy, '#0F172A');
  assert.equal(colors.neutralGray, '#CBD5E1');
  assert.equal(colors.white, '#FFFFFF');
  assert.equal(colors.background, '#F8FAFC');
});

test('semantic tokens and surfaces are defined', () => {
  assert.ok(colors.success);
  assert.ok(colors.warning);
  assert.ok(colors.error);
  assert.ok(colors.information);
  assert.ok(colors.disabled);
  assert.ok(colors.surface);
  assert.ok(colors.border);
  assert.ok(colors.dangerSurface);
  assert.ok(colors.warningSurface);
  assert.ok(colors.infoSurface);
});

test('typography uses Inter and tabular financial numbers', () => {
  assert.match(typography.fontFamily, /^Inter/);
  assert.equal(typography.financial.variantNumeric, 'tabular-nums');
  assert.ok(typography.display.size > typography.h1.size);
  assert.ok(typography.h1.size > typography.h2.size);
  assert.ok(typography.h2.size > typography.h3.size);
});

test('spacing, radii, shadows, breakpoints, and zIndex scales are consistent', () => {
  assert.equal(spacing.xs, 4);
  assert.equal(spacing.md, 16);
  assert.equal(radii.md, 12);
  assert.equal(radii.lg, 16);
  assert.ok(shadows.card.includes('rgba'));
  assert.equal(breakpoints.sm, 640);
  assert.equal(breakpoints.xl, 1280);
  assert.ok(zIndex.toast > zIndex.modal);
});

test('cssVariables expose core brand and semantic tokens', () => {
  assert.equal(cssVariables['--dk-primary'], colors.primaryEmerald);
  assert.equal(cssVariables['--dk-accent'], colors.accentGreen);
  assert.equal(cssVariables['--dk-bg'], colors.background);
  assert.equal(cssVariables['--dk-radius-lg'], '16px');
});

test('brand identity is DUKAAMO in English and Somali', () => {
  assert.equal(brand.name, 'DUKAAMO');
  assert.equal(brand.taglineEn, 'Your Market. Your Choice.');
  assert.equal(brand.taglineSo, 'Suuqaaga, Doorashadaada');
});
