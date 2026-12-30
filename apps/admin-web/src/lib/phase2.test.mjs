import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('admin web uses independent Emerald shell and @dukaamo/ui components', () => {
  const adminHome = readFileSync(join(root, '..', 'app', 'page.tsx'), 'utf8');
  assert.ok(adminHome.includes("from '@dukaamo/ui'"));
  assert.ok(adminHome.includes('Sidebar'));
  assert.ok(adminHome.includes('KpiCard'));
  assert.ok(adminHome.includes('Super Admin Portal'));
});
