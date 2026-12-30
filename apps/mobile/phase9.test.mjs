import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const appRoot = import.meta.dirname;

test('mobile app includes Cloudinary signed upload helper, private KYC notice, and storefront asset key wiring without admin views', () => {
  const helper = fs.readFileSync(path.join(appRoot, 'lib/media-upload.ts'), 'utf8');
  assert.match(helper, /createMediaUploadSignature/);
  assert.match(helper, /confirmMediaUpload/);

  const onboarding = fs.readFileSync(path.join(appRoot, 'app/seller/onboarding.tsx'), 'utf8');
  assert.match(onboarding, /getMediaConfigStatus/);
  assert.match(onboarding, /privateKycDocNotice/);

  const shop = fs.readFileSync(path.join(appRoot, 'app/seller/shop.tsx'), 'utf8');
  assert.match(shop, /logoAssetKey/);
  assert.match(shop, /bannerAssetKey/);
  assert.equal(fs.existsSync(path.join(appRoot, 'app/admin')), false);
});
