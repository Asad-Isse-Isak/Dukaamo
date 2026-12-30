'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  CreditCard,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Package,
  ShieldAlert,
  ShoppingBag,
  Store,
} from 'lucide-react';
import type {
  AccessControlSummary,
  EscrowEligibilityDto,
  EscrowRecordDto,
  EscrowRecordStatus,
  LedgerAccountDto,
  LedgerTransactionDto,
  LedgerTransactionSummaryDto,
} from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { buildAdminNav } from '../../components/admin-nav';
import {
  ESCROW_RECORD_STATUS_KEY,
  LEDGER_ACCOUNT_TYPE_KEY,
  LEDGER_DIRECTION_KEY,
  LEDGER_REFERENCE_TYPE_KEY,
  escrowRecordBadgeClass,
} from '../../lib/ledger-status';

const ALL_ESCROW_STATUSES: EscrowRecordStatus[] = [
  'HELD',
  'ELIGIBLE',
  'SETTLED',
  'REFUNDED',
  'DISPUTED',
];

function formatMoney(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function AdminLedgerPage() {
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [accounts, setAccounts] = useState<LedgerAccountDto[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransactionSummaryDto[]>([]);
  const [escrow, setEscrow] = useState<EscrowRecordDto[]>([]);
  const [escrowFilter, setEscrowFilter] = useState<EscrowRecordStatus | ''>('');
  const [journalDetail, setJournalDetail] = useState<LedgerTransactionDto | null>(null);
  const [eligibility, setEligibility] = useState<Record<string, EscrowEligibilityDto>>({});
  const [disputeReasons, setDisputeReasons] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    let accessRes: AccessControlSummary;
    try {
      accessRes = await adminApi.getMyAccess();
      setAccess(accessRes);
    } catch {
      setAccess(null);
      setAccounts([]);
      setTransactions([]);
      setEscrow([]);
      setLoading(false);
      return;
    }
    if (hasPermission(accessRes, 'ledger.read')) {
      try {
        const [accountList, journalList, escrowList] = await Promise.all([
          adminApi.listLedgerAccounts(),
          adminApi.listLedgerTransactions({ limit: 25 }),
          adminApi.listEscrowRecords({
            limit: 25,
            ...(escrowFilter ? { status: escrowFilter } : {}),
          }),
        ]);
        setAccounts(accountList);
        setTransactions(journalList.items);
        setEscrow(escrowList.items);
      } catch (err) {
        setErrorMessage(extractAdminError(err, translate('en', 'ledgerLoadError')));
      }
    }
    setLoading(false);
  }, [escrowFilter]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  async function handleViewJournal(transactionId: string) {
    setErrorMessage(null);
    try {
      setJournalDetail(await adminApi.getLedgerTransaction(transactionId));
    } catch (error) {
      setErrorMessage(extractAdminError(error, translate('en', 'ledgerLoadError')));
    }
  }

  async function handleCheckEligibility(paymentId: string) {
    setErrorMessage(null);
    try {
      const result = await adminApi.getEscrowEligibility(paymentId);
      setEligibility((prev) => ({ ...prev, [paymentId]: result }));
    } catch (error) {
      setErrorMessage(extractAdminError(error, translate('en', 'ledgerLoadError')));
    }
  }

  async function handleFlagDispute(paymentId: string) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const updated = await adminApi.flagEscrowDispute(paymentId, {
        reason: disputeReasons[paymentId]?.trim() || undefined,
      });
      setNotice(translate('en', 'escrowDisputeNotice'));
      setEscrow((prev) => prev.map((record) => (record.id === updated.id ? updated : record)));
      setEligibility((prev) => {
        const next = { ...prev };
        delete next[paymentId];
        return next;
      });
    } catch (error) {
      setErrorMessage(extractAdminError(error, translate('en', 'escrowDisputeError')));
    }
  }

  const sidebarItems = buildAdminNav('/ledger', access);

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
              {translate('en', 'adminLedgerTitle')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              {translate('en', 'adminOnlyLedger')} (<code>ledger.read</code> /{' '}
              <code>payments.manage</code>).
            </p>
          </div>
          <VerifiedBadge label="Double-entry ledger" />
        </header>

        {notice ? (
          <div
            role="status"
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
            <Skeleton height={24} width="40%" />
            <Skeleton height={90} />
          </div>
        ) : !access ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <div className="dk-h3" style={{ margin: 0 }}>
              Admin Sign-In Required
            </div>
            <Link
              href="/login"
              className="dk-btn dk-btn-primary dk-btn-sm"
              style={{ width: 'fit-content' }}
            >
              {translate('en', 'adminPortalLogin')}
            </Link>
          </div>
        ) : !hasPermission(access, 'ledger.read') ? (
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
              {translate('en', 'accessDeniedBody')} Required permission: <code>ledger.read</code>.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 24 }}>
            {/* Ledger accounts */}
            <section style={{ display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Landmark size={17} aria-hidden="true" />
                {translate('en', 'ledgerAccountsTitle')}
              </h2>
              {accounts.length === 0 ? (
                <div className="dk-card" style={{ padding: 20 }}>
                  <p className="dk-caption" style={{ margin: 0 }}>
                    {translate('en', 'adminLedgerEmpty')}
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 12,
                  }}
                >
                  {accounts.map((account) => (
                    <div
                      key={account.id}
                      className="dk-card"
                      style={{ padding: 16, display: 'grid', gap: 6 }}
                    >
                      <div className="dk-caption" style={{ margin: 0 }}>
                        {translate('en', LEDGER_ACCOUNT_TYPE_KEY[account.type])}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', wordBreak: 'break-all' }}>
                        {account.code}
                      </div>
                      <strong
                        style={{
                          color: account.balance < 0 ? '#B91C1C' : '#064E3B',
                          fontSize: 15,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatMoney(account.balance, account.currency)}
                      </strong>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Journals */}
            <section style={{ display: 'grid', gap: 12 }}>
              <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <ClipboardList size={17} aria-hidden="true" />
                {translate('en', 'ledgerTransactionsTitle')}
              </h2>
              {transactions.length === 0 ? (
                <div className="dk-card" style={{ padding: 20 }}>
                  <p className="dk-caption" style={{ margin: 0 }}>
                    {translate('en', 'adminLedgerEmpty')}
                  </p>
                </div>
              ) : (
                transactions.map((journal) => (
                  <div
                    key={journal.id}
                    className="dk-card"
                    style={{ padding: 18, display: 'grid', gap: 10 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div className="dk-h3" style={{ margin: 0 }}>
                          {translate('en', LEDGER_REFERENCE_TYPE_KEY[journal.referenceType])}
                        </div>
                        <div className="dk-caption">
                          {translate('en', 'ledgerReferenceLabel')}: {journal.referenceId.slice(0, 8)}… ·{' '}
                          {journal.postedAt.slice(0, 10)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className="dk-badge dk-badge-retail">
                          {translate('en', 'ledgerEntriesLabel')}: {journal.entryCount}
                        </span>
                        <strong style={{ color: '#064E3B', fontSize: 14 }}>
                          {formatMoney(journal.totalAmount, journal.currency)}
                        </strong>
                      </div>
                    </div>
                    <div className="dk-caption">{journal.description}</div>
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          void handleViewJournal(journal.id);
                        }}
                      >
                        <ClipboardList size={13} aria-hidden="true" />
                        {journalDetail?.id === journal.id ? 'Refresh lines' : 'View lines'}
                      </Button>
                    </div>
                    {journalDetail?.id === journal.id ? (
                      <div className="dk-card" style={{ padding: 14, display: 'grid', gap: 8 }}>
                        <div className="dk-caption">
                          {translate('en', 'ledgerTransactionDetailTitle')} ·{' '}
                          {translate('en', 'ledgerPostedByLabel')}: {journalDetail.postedByUserId ?? '—'}
                        </div>
                        <div style={{ display: 'grid', gap: 6 }}>
                          {journalDetail.entries.map((entry) => (
                            <div
                              key={entry.id}
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr auto auto',
                                gap: 10,
                                alignItems: 'center',
                                fontSize: 12,
                                borderTop: '1px solid #E2E8F0',
                                paddingTop: 6,
                              }}
                            >
                              <span style={{ wordBreak: 'break-all' }}>
                                <strong>{entry.accountCode}</strong>{' '}
                                <span className="dk-caption">
                                  {translate('en', LEDGER_ACCOUNT_TYPE_KEY[entry.accountType])}
                                </span>
                              </span>
                              <span className="dk-badge dk-badge-wholesale">
                                {translate('en', LEDGER_DIRECTION_KEY[entry.direction])}
                              </span>
                              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {formatMoney(entry.amount, entry.currency)}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </section>

            {/* Escrow settlement */}
            <section style={{ display: 'grid', gap: 12 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CreditCard size={17} aria-hidden="true" />
                  {translate('en', 'ledgerEscrowTitle')}
                </h2>
                <div style={{ maxWidth: 240 }}>
                  <SelectField
                    id="escrow-status-filter"
                    label={translate('en', 'escrowStatusLabel')}
                    value={escrowFilter}
                    onChange={(e) => setEscrowFilter(e.target.value as EscrowRecordStatus | '')}
                  >
                    <option value="">All statuses</option>
                    {ALL_ESCROW_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {translate('en', ESCROW_RECORD_STATUS_KEY[status])}
                      </option>
                    ))}
                  </SelectField>
                </div>
              </div>

              {escrow.length === 0 ? (
                <div className="dk-card" style={{ padding: 20 }}>
                  <p className="dk-caption" style={{ margin: 0 }}>
                    {translate('en', 'adminLedgerEmpty')}
                  </p>
                </div>
              ) : (
                escrow.map((record) => (
                  <div
                    key={record.id}
                    className="dk-card"
                    style={{ padding: 18, display: 'grid', gap: 10 }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div className="dk-h3" style={{ margin: 0 }}>
                          {translate('en', 'escrowStatusLabel')} · {record.paymentId.slice(0, 8)}…
                        </div>
                        <div className="dk-caption">
                          {translate('en', 'ledgerReferenceLabel')}: {record.orderId.slice(0, 8)}… ·{' '}
                          {record.heldAt.slice(0, 10)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className={escrowRecordBadgeClass(record.status)}>
                          {translate('en', ESCROW_RECORD_STATUS_KEY[record.status])}
                        </span>
                        <strong style={{ color: '#064E3B', fontSize: 14 }}>
                          {formatMoney(record.amount, record.currency)}
                        </strong>
                        {record.refundedAmount > 0 ? (
                          <span className="dk-caption">
                            {translate('en', 'refundAmountLabel')}:{' '}
                            {formatMoney(record.refundedAmount, record.currency)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {record.disputeReason ? (
                      <div className="dk-caption" style={{ color: '#B91C1C' }}>
                        {translate('en', 'escrowDisputeReasonLabel')}: {record.disputeReason}
                      </div>
                    ) : null}

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          void handleCheckEligibility(record.paymentId);
                        }}
                      >
                        {translate('en', 'escrowEligibilityLabel')}
                      </Button>
                      {eligibility[record.paymentId] ? (
                        <span
                          className={
                            eligibility[record.paymentId].eligible
                              ? 'dk-badge dk-badge-verified'
                              : 'dk-badge'
                          }
                        >
                          {eligibility[record.paymentId].eligible
                            ? translate('en', 'escrowEligibleLabel')
                            : translate('en', 'escrowNotEligibleLabel')}
                        </span>
                      ) : null}
                    </div>

                    {eligibility[record.paymentId]?.reasons.length ? (
                      <div className="dk-caption">
                        {eligibility[record.paymentId].reasons.join(', ')}
                      </div>
                    ) : null}

                    {hasPermission(access, 'payments.manage') && record.status !== 'DISPUTED' ? (
                      <div
                        style={{
                          display: 'flex',
                          gap: 8,
                          flexWrap: 'wrap',
                          alignItems: 'flex-end',
                          borderTop: '1px solid #E2E8F0',
                          paddingTop: 12,
                        }}
                      >
                        <div style={{ minWidth: 220 }}>
                          <TextField
                            id={`dispute-${record.id}`}
                            label={translate('en', 'escrowDisputeReasonLabel')}
                            value={disputeReasons[record.id] ?? ''}
                            onChange={(e) =>
                              setDisputeReasons((prev) => ({ ...prev, [record.id]: e.target.value }))
                            }
                            placeholder={translate('en', 'escrowDisputePlaceholder')}
                          />
                        </div>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            void handleFlagDispute(record.paymentId);
                          }}
                        >
                          {translate('en', 'escrowDisputeAction')}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
