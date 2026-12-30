import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const srcDir = path.resolve(import.meta.dirname, '..');

test('marketplace web provides Cloudinary signed upload helpers for private KYC and storefront media', () => {
  const helper = fs.readFileSync(path.join(srcDir, 'lib/media-upload.ts'), 'utf8');
  assert.match(helper, /createMediaUploadSignature/);
  assert.match(helper, /confirmMediaUpload/);
  assert.match(helper, /allowed_formats/);

  const onboarding = fs.readFileSync(path.join(srcDir, 'app/seller/onboarding/page.tsx'), 'utf8');
  assert.match(onboarding, /KYC_DOCUMENT/);
  assert.match(onboarding, /getMediaConfigStatus/);
  assert.match(onboarding, /getMediaAccessUrl/);

  const shop = fs.readFileSync(path.join(srcDir, 'app/seller/shop/page.tsx'), 'utf8');
  assert.match(shop, /SHOP_LOGO/);
  assert.match(shop, /SHOP_BANNER/);
  assert.match(shop, /RESTAURANT_LOGO/);
  assert.match(shop, /logoAssetKey/);
  assert.match(shop, /bannerAssetKey/);
});
