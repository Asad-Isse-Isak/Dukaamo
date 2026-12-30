'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert, Users } from 'lucide-react';
import type { AdminUserSummaryDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminUsersPage() {
  const { loading: authLoading, access, user: me, authError } = useAdminAuth();
  const [users, setUsers] = useState<AdminUserSummaryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [accountType, setAccountType] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canManage = hasPermission(access, 'users.manage');

  const load = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await adminApi.listAdminUsers({
        limit: 50,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(accountType ? { accountType } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      setUsers(res.items);
      setTotal(res.meta.total);
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load user accounts'));
    } finally {
      setLoading(false);
    }
  }, [canManage, search, accountType, statusFilter]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  async function changeStatus(u: AdminUserSummaryDto, status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED') {
    setBusyId(u.id);
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.updateAdminUserStatus(u.id, { status });
      setNotice(`${u.fullName} set to ${status}.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to update user status'));
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading || !access) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F5F9F7', color: '#0E5A43', fontSize: 14, fontWeight: 600 }}>
        {authError ?? 'Verifying admin session…'}
      </main>
    );
  }

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/users', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">USER GOVERNANCE</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Users</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Inspect customer, seller, and administrator accounts and suspend or reactivate access.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <VerifiedBadge label={`${total} Users`} />
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
          </div>
        </header>

        {notice ? <div role="status" className="dk-card" style={{ padding: '10px 14px', background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>{notice}</div> : null}
        {errorMessage ? <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>{errorMessage}</div> : null}

        {!canManage ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>users.manage</code>
          </div>
        ) : (
          <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <input
                className="dk-input"
                placeholder="Search name, email or phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ maxWidth: 280 }}
              />
              <div style={{ minWidth: 160 }}>
                <SelectField id="user-type" label="Account Type" value={accountType} onChange={(e) => setAccountType(e.target.value)}>
                  <option value="">All types</option>
                  <option value="CUSTOMER">Customer</option>
                  <option value="SELLER">Seller</option>
                  <option value="ADMIN">Admin</option>
                </SelectField>
              </div>
              <div style={{ minWidth: 180 }}>
                <SelectField id="user-status" label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="PENDING_VERIFICATION">Pending verification</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="DEACTIVATED">Deactivated</option>
                </SelectField>
              </div>
            </div>

            {loading ? (
              <Skeleton height={180} />
            ) : users.length === 0 ? (
              <div className="dk-caption" style={{ padding: 16 }}>No users match your filters.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="dk-table" style={{ width: '100%', minWidth: 700 }}>
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Last Login</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Users size={15} color="#0E5A43" aria-hidden="true" />
                            <div>
                              <div style={{ fontWeight: 700, color: '#10201B' }}>{u.fullName}</div>
                              <div className="dk-caption">{u.email ?? u.phone ?? u.id.slice(0, 8)}</div>
                            </div>
                          </div>
                        </td>
                        <td><span className="dk-badge">{u.accountType}</span></td>
                        <td>
                          <span
                            className="dk-badge"
                            style={{
                              background: u.status === 'ACTIVE' ? '#ECFDF5' : u.status === 'SUSPENDED' ? '#FEF2F2' : '#FEF3C7',
                              color: u.status === 'ACTIVE' ? '#065F46' : u.status === 'SUSPENDED' ? '#B91C1C' : '#92400E',
                              fontWeight: 700,
                            }}
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="dk-caption">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}</td>
                        <td>
                          {u.id === me?.id ? (
                            <span className="dk-caption">You</span>
                          ) : u.status === 'SUSPENDED' || u.status === 'DEACTIVATED' ? (
                            <Button variant="primary" size="sm" disabled={busyId === u.id} onClick={() => void changeStatus(u, 'ACTIVE')}>
                              Reactivate
                            </Button>
                          ) : (
                            <Button variant="danger" size="sm" disabled={busyId === u.id} onClick={() => void changeStatus(u, 'SUSPENDED')}>
                              Suspend
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
