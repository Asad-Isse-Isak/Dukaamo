'use client';

import { useCallback, useEffect, useState } from 'react';
import { History, RefreshCw, ShieldAlert } from 'lucide-react';
import type { AuditLogDto } from '@dukaamo/types';
import { Button, Sidebar, Skeleton, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminAuditLogsPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canRead = hasPermission(access, 'audit_logs.read');

  const load = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await adminApi.listAdminAuditLogs({
        limit: 50,
        ...(actionFilter.trim() ? { action: actionFilter.trim() } : {}),
        ...(resourceFilter.trim() ? { resource: resourceFilter.trim() } : {}),
      });
      setLogs(res.items);
      setTotal(res.meta.total);
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load audit logs'));
    } finally {
      setLoading(false);
    }
  }, [canRead, actionFilter, resourceFilter]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  if (authLoading || !access) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#F5F9F7', color: '#0E5A43', fontSize: 14, fontWeight: 600 }}>
        {authError ?? 'Verifying admin session…'}
      </main>
    );
  }

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/audit-logs', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">SECURITY &amp; COMPLIANCE</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Audit Logs</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Immutable log of administrative, payment, order, and security actions.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <VerifiedBadge label={`${total} Events`} />
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
          </div>
        </header>

        {errorMessage ? <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>{errorMessage}</div> : null}

        {!canRead ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>audit_logs.read</code>
          </div>
        ) : (
          <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input className="dk-input" placeholder="Filter by action (e.g. PAYMENT)…" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} style={{ maxWidth: 260 }} />
              <input className="dk-input" placeholder="Filter by resource (e.g. orders)…" value={resourceFilter} onChange={(e) => setResourceFilter(e.target.value)} style={{ maxWidth: 240 }} />
            </div>

            {loading ? (
              <Skeleton height={200} />
            ) : logs.length === 0 ? (
              <div className="dk-caption" style={{ padding: 16 }}>No audit events found.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="dk-table" style={{ width: '100%', minWidth: 720 }}>
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Action</th>
                      <th>Resource</th>
                      <th>Actor</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="dk-caption">{new Date(log.createdAt).toLocaleString()}</td>
                        <td>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#10201B' }}>
                            <History size={13} color="#0E5A43" aria-hidden="true" /> {log.action}
                          </span>
                        </td>
                        <td><code>{log.resource}</code>{log.resourceId ? ` · ${log.resourceId.slice(0, 8)}` : ''}</td>
                        <td className="dk-caption">{log.actorRole ?? 'SYSTEM'}{log.actorId ? ` · ${log.actorId.slice(0, 8)}` : ''}</td>
                        <td>
                          <Button variant="secondary" size="sm" onClick={() => setExpanded(expanded === log.id ? null : log.id)}>
                            {expanded === log.id ? 'Hide' : 'Inspect'}
                          </Button>
                          {expanded === log.id ? (
                            <pre style={{ marginTop: 8, padding: 10, borderRadius: 8, background: '#F8FAFC', fontSize: 11, maxWidth: 320, overflowX: 'auto' }}>
                              {JSON.stringify({ before: log.beforeState, after: log.afterState }, null, 2)}
                            </pre>
                          ) : null}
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
