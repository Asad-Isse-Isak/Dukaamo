import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));

test('mobile app is named DUKAAMO', () => {
  const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
  assert.equal(appJson.expo.name, 'DUKAAMO');
  assert.equal(appJson.expo.splash.backgroundColor, '#064E3B');
});
