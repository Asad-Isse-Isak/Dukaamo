import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('admin web Seller Verification Queue exposes signed private KYC document access via getMediaAccessUrl', () => {
  const sellersPage = fs.readFileSync(path.join(srcDir, 'app/sellers/page.tsx'), 'utf8');
  assert.match(sellersPage, /getMediaAccessUrl/);
  assert.match(sellersPage, /openSignedKyc/);
  assert.match(sellersPage, /sellers\.verify/);
});
