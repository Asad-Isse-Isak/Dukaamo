'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Scale, ShieldAlert } from 'lucide-react';
import type { AdminDisputeItemDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminDisputesPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [items, setItems] = useState<AdminDisputeItemDto[]>([]);
  const [resolution, setResolution] = useState<Record<string, 'RELEASE_HOLD' | 'REFUND_BUYER' | 'DISMISS'>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canResolve = hasPermission(access, 'disputes.resolve');

  const load = useCallback(async () => {
    if (!canResolve) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      setItems(await adminApi.listAdminDisputes());
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load disputes'));
    } finally {
      setLoading(false);
    }
  }, [canResolve]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  async function resolveItem(item: AdminDisputeItemDto) {
    if (!item.paymentId) return;
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.resolveAdminDispute(item.paymentId, {
        resolution: resolution[item.id] ?? 'DISMISS',
        note: notes[item.id]?.trim() || 'Resolved by admin',
      });
      setNotice(`Dispute ${item.id.slice(0, 8)} resolved.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to resolve dispute'));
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
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/disputes', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">SUPPORT &amp; ESCROW PROTECTION</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Disputes</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Review disputed escrow holds and orders and record audited resolutions.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <VerifiedBadge label={`${items.length} Open`} />
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
          </div>
        </header>

        {notice ? <div role="status" className="dk-card" style={{ padding: '10px 14px', background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>{notice}</div> : null}
        {errorMessage ? <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>{errorMessage}</div> : null}

        {!canResolve ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>disputes.resolve</code>
          </div>
        ) : (
          <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
            {loading ? (
              <Skeleton height={150} />
            ) : items.length === 0 ? (
              <div className="dk-caption" style={{ padding: 16 }}>No open escrow or order disputes right now.</div>
            ) : (
              items.map((item) => (
                <div key={item.id} style={{ padding: 14, borderRadius: 12, background: '#F8FBF9', border: '1px solid #E3EDE8', display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Scale size={15} color="#0E5A43" aria-hidden="true" />
                      <strong>{item.source} Dispute · Order {item.orderId.slice(0, 8)}</strong>
                    </div>
                    <strong style={{ color: '#0E5A43' }}>{item.currency} {item.amount.toFixed(2)}</strong>
                  </div>
                  <div className="dk-caption">{item.reason ?? 'No reason provided'} · {new Date(item.disputedAt).toLocaleString()}</div>
                  {item.paymentId ? (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <div style={{ minWidth: 180 }}>
                        <SelectField
                          id={`disp-${item.id}`}
                          label="Resolution"
                          value={resolution[item.id] ?? 'DISMISS'}
                          onChange={(e) => setResolution((prev) => ({ ...prev, [item.id]: e.target.value as 'RELEASE_HOLD' | 'REFUND_BUYER' | 'DISMISS' }))}
                        >
                          <option value="DISMISS">Return to Held</option>
                          <option value="RELEASE_HOLD">Mark Eligible for Payout</option>
                          <option value="REFUND_BUYER">Mark Refunded</option>
                        </SelectField>
                      </div>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <TextField
                          id={`disp-note-${item.id}`}
                          label="Resolution Note"
                          value={notes[item.id] ?? ''}
                          onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          placeholder="Reason for resolution"
                        />
                      </div>
                      <Button variant="primary" size="sm" onClick={() => void resolveItem(item)}>
                        Resolve
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </section>
        )}
      </main>
    </div>
  );
}
