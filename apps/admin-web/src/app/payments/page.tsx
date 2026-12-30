'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  ClipboardList,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  Package,
  ShieldAlert,
  ShoppingBag,
  Store,
} from 'lucide-react';
import type { AccessControlSummary, PaymentDto, PaymentStatus, PaymentSummaryDto } from '@dukaamo/types';
import { Button, SelectField, Sidebar, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { hasPermission, translate } from '@dukaamo/shared';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';
import { buildAdminNav } from '../../components/admin-nav';
import {
  ESCROW_STATUS_KEY,
  PAYMENT_STATUS_KEY,
  paymentStatusBadgeClass,
} from '../../lib/payment-status';

const ALL_STATUSES: PaymentStatus[] = [
  'INITIATED',
  'PENDING',
  'SUCCEEDED',
  'FAILED',
  'CANCELLED',
  'REFUNDED',
];

function formatMoney(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function AdminPaymentsPage() {
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [payments, setPayments] = useState<PaymentSummaryDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | ''>('');
  const [selected, setSelected] = useState<PaymentDto | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<Record<string, PaymentStatus | ''>>({});
  const [reconcileNotes, setReconcileNotes] = useState<Record<string, string>>({});
  const [refundAmounts, setRefundAmounts] = useState<Record<string, string>>({});
  const [refundReasons, setRefundReasons] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    let accessRes: AccessControlSummary;
    try {
      accessRes = await adminApi.getMyAccess();
      setAccess(accessRes);
    } catch {
      setAccess(null);
      setPayments([]);
      setLoading(false);
      return;
    }
    if (hasPermission(accessRes, 'payments.read')) {
      try {
        const list = await adminApi.listAdminPayments({
          limit: 50,
          ...(statusFilter ? { status: statusFilter } : {}),
        });
        setPayments(list.items);
      } catch (err) {
        setErrorMessage(extractAdminError(err, translate('en', 'paymentsLoadError')));
      }
    }
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  async function handleView(paymentId: string) {
    setErrorMessage(null);
    try {
      setSelected(await adminApi.getAdminPayment(paymentId));
    } catch (error) {
      setErrorMessage(extractAdminError(error, translate('en', 'paymentsLoadError')));
    }
  }

  async function runAction(
    label: string,
    action: () => Promise<PaymentDto>,
  ): Promise<void> {
    setErrorMessage(null);
    setNotice(null);
    try {
      const updated = await action();
      setSelected(updated);
      setNotice(`${label} · ${updated.orderNumber}`);
      await loadPayments();
    } catch (error) {
      setErrorMessage(extractAdminError(error, translate('en', 'paymentUpdateError')));
    }
  }

  const sidebarItems = buildAdminNav('/payments', access);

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
              {translate('en', 'adminPaymentsTitle')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              {translate('en', 'adminOnlyPayments')} (`payments.read` / <code>payments.reconcile</code>{' '}
              / <code>payments.manage</code>).
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <VerifiedBadge label="WaafiPay · Escrow" />
            <Link href="/payments/settings" className="dk-btn dk-btn-secondary dk-btn-sm">
              WaafiPay Settings →
            </Link>
          </div>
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
        ) : !hasPermission(access, 'payments.read') ? (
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
              {translate('en', 'accessDeniedBody')} Required permission: <code>payments.read</code>.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ maxWidth: 260 }}>
              <SelectField
                id="payment-status-filter"
                label={translate('en', 'paymentStatusLabel')}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as PaymentStatus | '')}
              >
                <option value="">All statuses</option>
                {ALL_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {translate('en', PAYMENT_STATUS_KEY[status])}
                  </option>
                ))}
              </SelectField>
            </div>

            {payments.length === 0 ? (
              <div className="dk-card" style={{ padding: 24 }}>
                <p className="dk-caption" style={{ margin: 0 }}>
                  {translate('en', 'adminPaymentsEmpty')}
                </p>
              </div>
            ) : (
              payments.map((payment) => {
                const canManage = hasPermission(access, 'payments.manage');
                const canReconcile = hasPermission(access, 'payments.reconcile');
                return (
                  <div
                    key={payment.id}
                    className="dk-card"
                    style={{ padding: 20, display: 'grid', gap: 12 }}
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
                          {payment.orderNumber}
                        </div>
                        <div className="dk-caption">
                          {payment.buyerId.slice(0, 8)}… · {payment.createdAt.slice(0, 10)}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <span className={paymentStatusBadgeClass(payment.status)}>
                          {translate('en', PAYMENT_STATUS_KEY[payment.status])}
                        </span>
                        <span className="dk-badge dk-badge-wholesale">
                          {translate('en', 'escrowStatusLabel')}:{' '}
                          {translate('en', ESCROW_STATUS_KEY[payment.escrowStatus])}
                        </span>
                        <strong style={{ color: '#064E3B', fontSize: 14 }}>
                          {formatMoney(payment.amount, payment.currency)}
                        </strong>
                      </div>
                    </div>

                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          void handleView(payment.id);
                        }}
                      >
                        <ClipboardList size={13} aria-hidden="true" />
                        {selected?.id === payment.id ? 'Refresh details' : 'View details'}
                      </Button>
                    </div>

                    {selected?.id === payment.id ? (
                      <div className="dk-card" style={{ padding: 14, display: 'grid', gap: 8 }}>
                        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 12 }}>
                          <span>
                            <strong>{translate('en', 'paymentProviderLabel')}:</strong>{' '}
                            <span className="dk-caption">{selected.provider}</span>
                          </span>
                          <span>
                            <strong>{translate('en', 'paymentReferenceLabel')}:</strong>{' '}
                            <span className="dk-caption">{selected.providerReference ?? '—'}</span>
                          </span>
                          <span>
                            <strong>{translate('en', 'refundAmountLabel')}:</strong>{' '}
                            <span className="dk-caption">
                              {formatMoney(selected.refundedAmount, selected.currency)}
                            </span>
                          </span>
                        </div>
                        {selected.failureReason ? (
                          <span className="dk-caption" style={{ color: '#B91C1C' }}>
                            {selected.failureReason}
                          </span>
                        ) : null}
                        <span className="dk-caption">
                          {translate('en', 'paymentAttemptsLabel')}: {selected.attempts.length} ·{' '}
                          {translate('en', 'paymentWebhookLabel')}: {selected.events.length}
                        </span>
                      </div>
                    ) : null}

                    {canReconcile || canManage ? (
                      <div
                        style={{
                          display: 'grid',
                          gap: 10,
                          borderTop: '1px solid #E2E8F0',
                          paddingTop: 12,
                        }}
                      >
                        {canReconcile ? (
                          <>
                            <SelectField
                              id={`reconcile-${payment.id}`}
                              label={translate('en', 'reconcileStatusLabel')}
                              value={reconcileTarget[payment.id] ?? ''}
                              onChange={(e) =>
                                setReconcileTarget((prev) => ({
                                  ...prev,
                                  [payment.id]: e.target.value as PaymentStatus | '',
                                }))
                              }
                            >
                              <option value="">Select corrected status</option>
                              {ALL_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {translate('en', PAYMENT_STATUS_KEY[status])}
                                </option>
                              ))}
                            </SelectField>
                            <TextField
                              id={`reconcile-note-${payment.id}`}
                              label={translate('en', 'reconcileNoteLabel')}
                              value={reconcileNotes[payment.id] ?? ''}
                              onChange={(e) =>
                                setReconcileNotes((prev) => ({ ...prev, [payment.id]: e.target.value }))
                              }
                              placeholder="Settlement reference or reason"
                            />
                            <div>
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={!reconcileTarget[payment.id]}
                                onClick={() =>
                                  void runAction(translate('en', 'reconcileAction'), () =>
                                    adminApi.reconcilePayment(payment.id, {
                                      status: reconcileTarget[payment.id] as PaymentStatus,
                                      note: reconcileNotes[payment.id]?.trim() || undefined,
                                    }),
                                  )
                                }
                              >
                                {translate('en', 'reconcileAction')}
                              </Button>
                            </div>
                          </>
                        ) : null}

                        {canManage ? (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                            <div style={{ minWidth: 150 }}>
                              <TextField
                                id={`refund-amount-${payment.id}`}
                                label={translate('en', 'refundAmountLabel')}
                                value={refundAmounts[payment.id] ?? ''}
                                onChange={(e) =>
                                  setRefundAmounts((prev) => ({ ...prev, [payment.id]: e.target.value }))
                                }
                                placeholder="0.00"
                              />
                            </div>
                            <div style={{ minWidth: 180 }}>
                              <TextField
                                id={`refund-reason-${payment.id}`}
                                label={translate('en', 'refundReasonLabel')}
                                value={refundReasons[payment.id] ?? ''}
                                onChange={(e) =>
                                  setRefundReasons((prev) => ({ ...prev, [payment.id]: e.target.value }))
                                }
                                placeholder="Reason for refund"
                              />
                            </div>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() =>
                                void runAction(translate('en', 'refundAction'), () => {
                                  const parsed = Number(refundAmounts[payment.id]);
                                  return adminApi.refundPayment(payment.id, {
                                    ...(Number.isFinite(parsed) && parsed > 0
                                      ? { amount: parsed }
                                      : {}),
                                    reason: refundReasons[payment.id]?.trim() || undefined,
                                  });
                                })
                              }
                            >
                              {translate('en', 'refundAction')}
                            </Button>
                            {payment.escrowStatus === 'HELD' ? (
                              <Button
                                variant="accent"
                                size="sm"
                                onClick={() =>
                                  void runAction(
                                    translate('en', 'releaseEscrowAction'),
                                    () => adminApi.releasePaymentEscrow(payment.id, {}),
                                  )
                                }
                              >
                                {translate('en', 'releaseEscrowAction')}
                              </Button>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>
    </div>
  );
}
