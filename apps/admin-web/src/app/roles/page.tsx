'use client';

import Link from 'next/link';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { KeyRound, LayoutDashboard, ShieldAlert, ShieldCheck } from 'lucide-react';
import type {
  AccessControlSummary,
  PermissionSummary,
  RoleScope,
  RoleSummary,
} from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { buildAdminNav } from '../../components/admin-nav';

export default function AdminRolesPage() {
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [permissions, setPermissions] = useState<PermissionSummary[]>([]);
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState('');
  const [scope, setScope] = useState<RoleScope>('PLATFORM');
  const [selectedPerms, setSelectedPerms] = useState<string[]>(['admin_portal.access']);
  const [editingRole, setEditingRole] = useState<RoleSummary | null>(null);
  const [targetUserId, setTargetUserId] = useState('');
  const [targetRoleCode, setTargetRoleCode] = useState('');
  const [targetBusinessId, setTargetBusinessId] = useState('');
  const [targetAccess, setTargetAccess] = useState<AccessControlSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadRbac = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    let accessRes: AccessControlSummary;
    try {
      accessRes = await adminApi.getMyAccess();
      setAccess(accessRes);
    } catch {
      setAccess(null);
      setLoading(false);
      return;
    }
    if (hasPermission(accessRes, 'roles.manage')) {
      try {
        const [rolesRes, permsRes] = await Promise.all([
          adminApi.listRoles(),
          adminApi.listPermissions(),
        ]);
        setRoles(rolesRes);
        setPermissions(permsRes);
      } catch (err) {
        setErrorMessage(extractAdminError(err, 'Failed to load roles and permissions'));
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadRbac();
  }, [loadRbac]);

  function togglePerm(code: string) {
    setSelectedPerms((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  }

  async function handleCreateRole(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const created = await adminApi.createRole({
        code: roleCode.trim().toUpperCase(),
        name: roleName.trim(),
        scope,
        permissionCodes: selectedPerms,
      });
      setNotice(`Created role ${created.code}.`);
      setRoleCode('');
      setRoleName('');
      await loadRbac();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to create role'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateRolePermissions(event: FormEvent) {
    event.preventDefault();
    if (!editingRole) return;
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const updated = await adminApi.updateRolePermissions(editingRole.id, selectedPerms);
      setNotice(`Permissions updated for ${updated.code}.`);
      setEditingRole(null);
      await loadRbac();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to update role permissions'));
    } finally {
      setSubmitting(false);
    }
  }

  async function inspectUserAccess() {
    setErrorMessage(null);
    setTargetAccess(null);
    try {
      setTargetAccess(await adminApi.getUserAccess(targetUserId.trim()));
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to load user access'));
    }
  }

  async function handleAssignUserRole(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.assignUserRole(targetUserId.trim(), {
        roleCode: targetRoleCode,
        ...(targetBusinessId.trim() ? { businessId: targetBusinessId.trim() } : {}),
      });
      setNotice(`Assigned ${targetRoleCode} to the user.`);
      await inspectUserAccess();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to assign user role'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeUserRole() {
    const role = roles.find((item) => item.code === targetRoleCode);
    if (!role) return;
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.revokeUserRole(
        targetUserId.trim(),
        role.id,
        targetBusinessId.trim() || undefined,
      );
      setNotice(`Revoked ${role.code} from the user.`);
      await inspectUserAccess();
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Failed to revoke user role'));
    } finally {
      setSubmitting(false);
    }
  }

  const sidebarItems = buildAdminNav('/roles', access);

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={sidebarItems} />
      <main
        style={{
          flex: 1,
          padding: 'clamp(20px, 3vw, 32px)',
          display: 'grid',
          gap: 24,
          alignContent: 'start',
        }}
      >
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>
              {translate('en', 'rolesPermissions')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              RBAC & CASL role definitions enforced by NestJS guards (`roles.manage`).
            </p>
          </div>
          <VerifiedBadge label="CASL + RBAC" />
        </header>

        {notice ? (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: '#ECFDF5',
              border: '1px solid #A7F3D0',
              color: '#065F46',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {notice}
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#B91C1C',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        {loading ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="35%" />
            <Skeleton height={80} />
          </div>
        ) : !access ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <div className="dk-h3" style={{ margin: 0 }}>
              Administrator Sign-In Required
            </div>
            <p className="dk-caption" style={{ margin: 0 }}>
              Sign in with Super Admin credentials + MFA to manage roles and permissions.
            </p>
            <div>
              <Link href="/login" className="dk-btn dk-btn-primary dk-btn-sm">
                {translate('en', 'adminPortalLogin')}
              </Link>
            </div>
          </div>
        ) : !hasPermission(access, 'roles.manage') ? (
          <div
            className="dk-card"
            style={{
              padding: 24,
              display: 'grid',
              gap: 12,
              borderColor: '#FECACA',
              background: '#FEF2F2',
            }}
          >
            <div
              className="dk-h3"
              style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}
            >
              <ShieldAlert size={18} aria-hidden="true" />
              {translate('en', 'accessDeniedTitle')}
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {translate('en', 'accessDeniedBody')} Required permission: <code>roles.manage</code>.
            </p>
          </div>
        ) : (
          <>
            <form
              onSubmit={handleCreateRole}
              className="dk-card"
              style={{ padding: 22, display: 'grid', gap: 16 }}
            >
              <div
                className="dk-h3"
                style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}
              >
                <ShieldCheck size={18} color="#064E3B" aria-hidden="true" />
                {translate('en', 'createCustomRole')}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 12,
                }}
              >
                <TextField
                  id="role-code"
                  label="Role Code"
                  value={roleCode}
                  onChange={(e) => setRoleCode(e.target.value)}
                  placeholder="CATALOG_MODERATOR"
                  required
                />
                <TextField
                  id="role-name"
                  label="Role Name"
                  value={roleName}
                  onChange={(e) => setRoleName(e.target.value)}
                  placeholder="Catalog Moderator"
                  required
                />
                <SelectField
                  id="role-scope"
                  label="Scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as RoleScope)}
                >
                  <option value="PLATFORM">PLATFORM</option>
                  <option value="BUSINESS">BUSINESS</option>
                  <option value="MARKETPLACE">MARKETPLACE</option>
                </SelectField>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {permissions.map((perm) => {
                  const checked = selectedPerms.includes(perm.code);
                  return (
                    <button
                      key={perm.id}
                      type="button"
                      onClick={() => togglePerm(perm.code)}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 999,
                        border: checked ? '1px solid #064E3B' : '1px solid #E2E8F0',
                        background: checked ? '#064E3B' : '#FFFFFF',
                        color: checked ? '#FFFFFF' : '#334155',
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {perm.code}
                    </button>
                  );
                })}
              </div>
              <div>
                <Button type="submit" variant="primary" size="md" loading={submitting}>
                  {translate('en', 'createCustomRole')}
                </Button>
              </div>
            </form>

            {editingRole ? (
              <form
                onSubmit={handleUpdateRolePermissions}
                className="dk-card"
                style={{ padding: 22, display: 'grid', gap: 14 }}
              >
                <div className="dk-h3" style={{ margin: 0 }}>
                  Update permissions for {editingRole.name} (<code>{editingRole.code}</code>)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {permissions.map((permission) => {
                    const checked = selectedPerms.includes(permission.code);
                    return (
                      <button
                        key={permission.id}
                        type="button"
                        onClick={() => togglePerm(permission.code)}
                        style={{
                          padding: '6px 10px',
                          borderRadius: 999,
                          border: checked ? '1px solid #064E3B' : '1px solid #E2E8F0',
                          background: checked ? '#064E3B' : '#FFFFFF',
                          color: checked ? '#FFFFFF' : '#334155',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {permission.code}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button type="submit" variant="primary" size="sm" loading={submitting}>
                    Save permissions
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setEditingRole(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            ) : null}

            <form
              onSubmit={handleAssignUserRole}
              className="dk-card"
              style={{ padding: 22, display: 'grid', gap: 14 }}
            >
              <div className="dk-h3" style={{ margin: 0 }}>
                Assign or revoke a user role
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 12,
                }}
              >
                <TextField
                  id="target-user-id"
                  label="User ID"
                  value={targetUserId}
                  onChange={(event) => setTargetUserId(event.target.value)}
                  required
                />
                <SelectField
                  id="target-role-code"
                  label="Role"
                  value={targetRoleCode}
                  onChange={(event) => setTargetRoleCode(event.target.value)}
                  required
                >
                  <option value="" disabled>
                    Select a role
                  </option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.code}>
                      {role.name} ({role.code})
                    </option>
                  ))}
                </SelectField>
                <TextField
                  id="target-business-id"
                  label="Business ID (optional)"
                  value={targetBusinessId}
                  onChange={(event) => setTargetBusinessId(event.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button type="submit" variant="primary" size="sm" loading={submitting}>
                  Assign role
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  loading={submitting}
                  disabled={!targetAccess?.roles.includes(targetRoleCode)}
                  onClick={() => {
                    void handleRevokeUserRole();
                  }}
                >
                  Revoke role
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    void inspectUserAccess();
                  }}
                >
                  Inspect access
                </Button>
              </div>
              {targetAccess ? (
                <div className="dk-caption">
                  Roles: {targetAccess.roles.join(', ') || 'none'} · Permissions:{' '}
                  {targetAccess.permissions.join(', ') || 'none'}
                </div>
              ) : null}
            </form>

            <div style={{ display: 'grid', gap: 12 }}>
              {roles.map((role) => (
                <div
                  key={role.id}
                  className="dk-card"
                  style={{ padding: 18, display: 'grid', gap: 10 }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div>
                      <div className="dk-h3" style={{ margin: 0 }}>
                        {role.name} (<code>{role.code}</code>)
                      </div>
                      <div className="dk-caption">{role.description || 'Custom role'}</div>
                    </div>
                    <span
                      className={
                        role.isSystem ? 'dk-badge dk-badge-verified' : 'dk-badge dk-badge-wholesale'
                      }
                    >
                      {role.scope} · {role.isSystem ? 'System' : 'Custom'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {role.permissions.map((perm) => (
                      <span key={perm} className="dk-badge dk-badge-retail">
                        {perm}
                      </span>
                    ))}
                  </div>
                  {!role.isSystem ? (
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setEditingRole(role);
                          setSelectedPerms(role.permissions);
                        }}
                      >
                        Edit permissions
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
