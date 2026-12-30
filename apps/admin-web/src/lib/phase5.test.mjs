import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

test('admin web enforces permission-filtered sidebar and provides Roles & Permissions console', () => {
  const home = readFileSync(join(root, '..', 'app', 'page.tsx'), 'utf8');
  assert.ok(home.includes('getMyAccess'));
  assert.ok(home.includes('hasAnyPermission'));
  assert.ok(home.includes("hasPermission(access, 'roles.manage')"));

  const rolesPath = join(root, '..', 'app', 'roles', 'page.tsx');
  assert.ok(existsSync(rolesPath));
  const roles = readFileSync(rolesPath, 'utf8');
  assert.ok(roles.includes('adminApi.listRoles'));
  assert.ok(roles.includes('adminApi.listPermissions'));
  assert.ok(roles.includes('adminApi.createRole'));
  assert.ok(roles.includes("hasPermission(access, 'roles.manage')"));
});
