'use client';

import { useCallback, useEffect, useState } from 'react';
import { Banknote, CheckCircle2, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import type { WithdrawalRequestDto } from '@dukaamo/types';
import { Button, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { buildAdminNav } from '../../components/admin-nav';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { useAdminAuth } from '../../lib/use-admin-auth';

export default function AdminWithdrawalsPage() {
  const { loading: authLoading, access, authError } = useAdminAuth();
  const [items, setItems] = useState<WithdrawalRequestDto[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canApprove = hasPermission(access, 'withdrawals.approve');

  const load = useCallback(async () => {
    if (!canApprove) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      setItems(await adminApi.listAdminWithdrawals());
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to load withdrawal requests'));
    } finally {
      setLoading(false);
    }
  }, [canApprove]);

  useEffect(() => {
    if (authLoading || !access) return;
    void load();
  }, [authLoading, access, load]);

  async function decide(item: WithdrawalRequestDto, decision: 'APPROVE' | 'REJECT') {
    setBusyId(item.id);
    setErrorMessage(null);
    setNotice(null);
    try {
      await adminApi.decideAdminWithdrawal(item.id, {
        decision,
        note: notes[item.id]?.trim() || undefined,
      });
      setNotice(`Withdrawal for ${item.businessName} ${decision === 'APPROVE' ? 'approved' : 'rejected'}.`);
      await load();
    } catch (err) {
      setErrorMessage(extractAdminError(err, 'Failed to process withdrawal decision'));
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
      <Sidebar title={translate('en', 'superAdmin')} items={buildAdminNav('/withdrawals', access)} />
      <main className="dk-admin-main">
        <header className="dk-admin-header">
          <div>
            <span className="dk-admin-eyebrow">SELLER PAYOUTS</span>
            <h1 className="dk-h1" style={{ margin: '4px 0 0' }}>Withdrawals</h1>
            <p className="dk-caption" style={{ margin: '2px 0 0' }}>
              Approve or reject seller payout requests (self-approval is strictly blocked).
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <VerifiedBadge label={`${items.filter((i) => i.status === 'PENDING').length} Pending`} />
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </Button>
          </div>
        </header>

        {notice ? <div role="status" className="dk-card" style={{ padding: '10px 14px', background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>{notice}</div> : null}
        {errorMessage ? <div role="alert" className="dk-card" style={{ padding: '10px 14px', background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>{errorMessage}</div> : null}

        {!canApprove ? (
          <div className="dk-card" style={{ padding: 20, borderColor: '#FECACA', background: '#FEF2F2', color: '#B91C1C', display: 'flex', gap: 8, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" /> Required permission: <code>withdrawals.approve</code>
          </div>
        ) : (
          <section className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
            {loading ? (
              <Skeleton height={150} />
            ) : items.length === 0 ? (
              <div className="dk-caption" style={{ padding: 16 }}>No seller withdrawal requests yet.</div>
            ) : (
              items.map((item) => (
                <div key={item.id} style={{ padding: 14, borderRadius: 12, background: '#F8FBF9', border: '1px solid #E3EDE8', display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Banknote size={15} color="#0E5A43" aria-hidden="true" />
                      <strong>{item.businessName}</strong>
                      <span className="dk-badge">{item.status}</span>
                    </div>
                    <strong style={{ color: '#0E5A43' }}>{item.currency} {item.amount.toFixed(2)}</strong>
                  </div>
                  <div className="dk-caption">
                    {item.payoutChannel} ({item.payoutAccountMasked}) · Requested {new Date(item.createdAt).toLocaleString()}
                    {item.note ? ` · ${item.note}` : ''}
                  </div>
                  {item.status === 'PENDING' ? (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        <TextField
                          id={`wd-note-${item.id}`}
                          label="Decision Note"
                          value={notes[item.id] ?? ''}
                          onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          placeholder="Optional reference or reason"
                        />
                      </div>
                      <Button variant="primary" size="sm" disabled={busyId === item.id} onClick={() => void decide(item, 'APPROVE')}>
                        <CheckCircle2 size={14} aria-hidden="true" /> Approve
                      </Button>
                      <Button variant="danger" size="sm" disabled={busyId === item.id} onClick={() => void decide(item, 'REJECT')}>
                        <XCircle size={14} aria-hidden="true" /> Reject
                      </Button>
                    </div>
                  ) : item.decisionNote ? (
                    <div className="dk-caption">Decision note: {item.decisionNote}</div>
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
