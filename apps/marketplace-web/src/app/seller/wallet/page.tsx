'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Clock, ShieldCheck, Wallet } from 'lucide-react';
import type { SellerWalletDto, WithdrawalRequestDto } from '@dukaamo/types';
import { KpiCard, SelectField, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission } from '@dukaamo/shared';
import {
  buildSellerNav,
  DashboardAuthGate,
  DashboardHeaderBar,
} from '../../../components/dashboard-shell';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { useRequireAuth } from '../../../lib/use-require-auth';

function money(n: number, currency = 'USD'): string {
  return `${currency} ${n.toFixed(2)}`;
}

export default function SellerWalletPage() {
  const { loading: authLoading, user, access, error: authError, signOut } = useRequireAuth();
  const [wallet, setWallet] = useState<SellerWalletDto | null>(null);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequestDto[]>([]);
  const [businessId, setBusinessId] = useState('');
  const [amount, setAmount] = useState('');
  const [payoutChannel, setPayoutChannel] = useState<'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'SAHAL' | 'BANK'>('EVC_PLUS');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canReadWallet = hasPermission(access, 'wallet.read');
  const canRequest = hasPermission(access, 'withdrawals.request');

  const load = useCallback(async () => {
    if (!canReadWallet) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const [w, list] = await Promise.all([
        marketplaceApi.getSellerWallet(),
        marketplaceApi.listSellerWithdrawals(),
      ]);
      setWallet(w);
      setWithdrawals(list);
      if (!businessId && w.businesses.length > 0) {
        setBusinessId(w.businesses[0].businessId);
      }
    } catch (err) {
      setErrorMessage(extractErrorMessage(err, 'Failed to load wallet balances'));
    } finally {
      setLoading(false);
    }
  }, [canReadWallet, businessId]);

  useEffect(() => {
    if (!user) return;
    void load();
  }, [user, load]);

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    setErrorMessage(null);
    try {
      const parsedAmount = Number(amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw new Error('Please enter a valid payout amount');
      }
      if (wallet && parsedAmount < wallet.minPayoutAmount) {
        throw new Error(`Minimum payout amount is ${money(wallet.minPayoutAmount, wallet.currency)}`);
      }
      const created = await marketplaceApi.requestSellerWithdrawal({
        businessId,
        amount: parsedAmount,
        payoutChannel,
        payoutAccount: payoutAccount.trim(),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setAmount('');
      setNote('');
      setNotice(`Withdrawal request of ${money(created.amount, created.currency)} submitted for admin approval.`);
      await load();
    } catch (err) {
      setErrorMessage(extractErrorMessage(err, 'Failed to submit withdrawal request'));
    } finally {
      setSubmitting(false);
    }
  }

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <div className="dk-shell">
      <Sidebar title="Seller Center" items={buildSellerNav('/seller/wallet', access)} />
      <main className="dk-dash-main">
        <DashboardHeaderBar
          eyebrow="SELLER FINANCE"
          title="Wallet & Payouts"
          subtitle="Track held escrow funds, settled earnings, and request mobile-money or bank withdrawals."
          user={user}
          roleLabel="Seller"
          onSignOut={signOut}
        />

        {notice ? (
          <div role="status" className="dk-dash-card" style={{ background: '#ECFDF5', borderColor: '#A7F3D0', color: '#065F46', fontSize: 13.5, fontWeight: 600 }}>
            {notice}
          </div>
        ) : null}
        {errorMessage ? (
          <div role="alert" className="dk-dash-card" style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', fontSize: 13.5, fontWeight: 600 }}>
            {errorMessage}
          </div>
        ) : null}

        {loading ? (
          <div className="dk-dash-kpi-grid">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} height={110} />)}
          </div>
        ) : (
          <>
            <div className="dk-dash-kpi-grid">
              <KpiCard
                label="Available to Withdraw"
                value={money(wallet?.totalAvailable ?? 0, wallet?.currency)}
                hint={`Min payout ${money(wallet?.minPayoutAmount ?? 10, wallet?.currency)}`}
                icon={<Wallet size={18} aria-hidden="true" />}
              />
              <KpiCard
                label="Held in Escrow"
                value={money(wallet?.totalHeldEscrow ?? 0, wallet?.currency)}
                hint="Released after delivery confirmation"
                icon={<ShieldCheck size={18} aria-hidden="true" />}
              />
              <KpiCard
                label="Pending Withdrawals"
                value={money(wallet?.totalPendingWithdrawals ?? 0, wallet?.currency)}
                hint="Awaiting admin approval"
                icon={<Clock size={18} aria-hidden="true" />}
              />
              <KpiCard
                label="Total Settled"
                value={money(wallet?.totalSettled ?? 0, wallet?.currency)}
                hint="Completed escrow releases"
                icon={<CheckCircle2 size={18} aria-hidden="true" />}
              />
            </div>

            <div className="dk-dash-split">
              <section className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B' }}>
                  Withdrawal History ({withdrawals.length})
                </h2>
                {withdrawals.length === 0 ? (
                  <div style={{ padding: 20, textAlign: 'center', fontSize: 13, color: '#5D6F68', background: '#F8FBF9', borderRadius: 12, border: '1px dashed #D6E4DD' }}>
                    No withdrawal requests yet. Once you earn settled sales, you can request payouts here.
                  </div>
                ) : (
                  <div className="dk-dash-table-wrap">
                    <table className="dk-table">
                      <thead>
                        <tr>
                          <th>Business</th>
                          <th>Channel</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {withdrawals.map((w) => (
                          <tr key={w.id}>
                            <td style={{ fontWeight: 700 }}>{w.businessName}</td>
                            <td>{w.payoutChannel} ({w.payoutAccountMasked})</td>
                            <td style={{ fontWeight: 800, color: '#0E5A43' }}>{money(w.amount, w.currency)}</td>
                            <td>
                              <span
                                className="dk-badge"
                                style={{
                                  background: w.status === 'APPROVED' ? '#ECFDF5' : w.status === 'REJECTED' ? '#FEF2F2' : '#FEF3C7',
                                  color: w.status === 'APPROVED' ? '#065F46' : w.status === 'REJECTED' ? '#B91C1C' : '#92400E',
                                }}
                              >
                                {w.status}
                              </span>
                            </td>
                            <td>{new Date(w.createdAt).toLocaleDateString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Banknote size={18} color="#0E5A43" aria-hidden="true" />
                  Request Withdrawal
                </h2>
                {!canRequest || !wallet || wallet.businesses.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 13, color: '#5D6F68' }}>
                    Approved seller businesses are required before requesting payouts.
                  </p>
                ) : (
                  <form onSubmit={handleRequest} style={{ display: 'grid', gap: 10 }}>
                    <SelectField id="wd-biz" label="Business" value={businessId} onChange={(e) => setBusinessId(e.target.value)}>
                      {wallet.businesses.map((b) => (
                        <option key={b.businessId} value={b.businessId}>
                          {b.businessName} ({money(b.availableBalance, b.currency)})
                        </option>
                      ))}
                    </SelectField>
                    <TextField id="wd-amount" label="Amount (USD)" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="50.00" required />
                    <SelectField id="wd-channel" label="Payout Channel" value={payoutChannel} onChange={(e) => setPayoutChannel(e.target.value as 'WAAFIPAY' | 'EVC_PLUS' | 'ZAAD' | 'SAHAL' | 'BANK')}>
                      <option value="EVC_PLUS">EVC Plus</option>
                      <option value="ZAAD">ZAAD</option>
                      <option value="SAHAL">Sahal</option>
                      <option value="WAAFIPAY">WaafiPay</option>
                      <option value="BANK">Bank Account</option>
                    </SelectField>
                    <TextField id="wd-account" label="Wallet / Account Number" value={payoutAccount} onChange={(e) => setPayoutAccount(e.target.value)} placeholder="+252 6X XXX XXXX" required />
                    <TextField id="wd-note" label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
                    <button type="submit" className="dk-pill-btn dk-pill-btn-primary" disabled={submitting} style={{ minHeight: 42, justifyContent: 'center' }}>
                      {submitting ? 'Submitting…' : 'Submit Payout Request'}
                    </button>
                  </form>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
