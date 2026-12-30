import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('marketplace web provides Seller Onboarding & KYC submission flow inside shared app', () => {
  const onboardingPath = join(root, '..', 'app', 'seller', 'onboarding', 'page.tsx');
  assert.ok(existsSync(onboardingPath));
  const onboarding = readFileSync(onboardingPath, 'utf8');
  assert.ok(onboarding.includes('createSellerApplication'));
  assert.ok(onboarding.includes('attachSellerDocument'));
  assert.ok(onboarding.includes('submitSellerApplication'));
});
