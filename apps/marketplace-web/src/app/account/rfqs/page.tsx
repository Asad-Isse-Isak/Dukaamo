'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { FileText, ShieldAlert, Truck } from 'lucide-react';
import type {
  QuotationStatus,
  RfqRequestDto,
  RfqStatus,
} from '@dukaamo/types';
import { Button, EmptyState, SelectField, Skeleton } from '@dukaamo/ui';
import { hasPermission, translate, type MessageKey } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { useRequireAuth } from '../../../lib/use-require-auth';
import { DashboardAuthGate } from '../../../components/dashboard-shell';

const RFQ_STATUS_LABEL: Record<RfqStatus, MessageKey> = {
  OPEN: 'rfqStatusOpen',
  QUOTED: 'rfqStatusQuoted',
  ACCEPTED: 'rfqStatusAccepted',
  DECLINED: 'rfqStatusDeclined',
  CANCELLED: 'rfqStatusCancelled',
  EXPIRED: 'rfqStatusExpired',
};

const QUOTATION_STATUS_LABEL: Record<QuotationStatus, MessageKey> = {
  PENDING: 'quotationStatusPending',
  ACCEPTED: 'quotationStatusAccepted',
  DECLINED: 'quotationStatusDeclined',
  WITHDRAWN: 'quotationStatusWithdrawn',
  EXPIRED: 'quotationStatusExpired',
};

function formatMoney(value: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
}

export default function BuyerRfqsPage() {
  const t = useCallback((key: Parameters<typeof translate>[1]) => translate('en', key), []);

  const { loading: authLoading, user, access, error: authError } = useRequireAuth();
  const [loadingRfqs, setLoadingRfqs] = useState(false);
  const [rfqs, setRfqs] = useState<RfqRequestDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<RfqStatus | ''>('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const canRead = hasPermission(access, 'quotes.read');

  const loadRfqs = useCallback(async () => {
    setLoadingRfqs(true);
    try {
      const res = await marketplaceApi.listBuyerRfqs({
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 50,
      });
      setRfqs(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load your quotation requests'));
      setRfqs([]);
    } finally {
      setLoadingRfqs(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (hasPermission(access, 'quotes.read')) {
      void loadRfqs();
    }
  }, [access, loadRfqs]);

  async function decide(quotationId: string, status: 'ACCEPTED' | 'DECLINED') {
    setBusyId(quotationId);
    setErrorMessage(null);
    setNotice(null);
    try {
      await marketplaceApi.decideQuotation(quotationId, { status });
      setNotice(status === 'ACCEPTED' ? 'Quotation accepted.' : 'Quotation declined.');
      await loadRfqs();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to update quotation'));
    } finally {
      setBusyId(null);
    }
  }

  async function cancelRfq(rfqId: string) {
    setBusyId(rfqId);
    setErrorMessage(null);
    setNotice(null);
    try {
      await marketplaceApi.updateBuyerRfqStatus(rfqId, { status: 'CANCELLED' });
      setNotice('Quotation request cancelled.');
      await loadRfqs();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to cancel request'));
    } finally {
      setBusyId(null);
    }
  }

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <main style={{ minHeight: '100vh', background: '#F8FAFC' }}>
      <section style={{ maxWidth: 1080, margin: '0 auto', padding: '28px 24px 48px', display: 'grid', gap: 20 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="dk-h1" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
              <FileText size={24} color="#064E3B" aria-hidden="true" />
              {t('myRfqs')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              Track the quotation requests you sent to suppliers and accept the offers you like.
            </p>
          </div>
          <SelectField
            id="buyer-rfq-status"
            label="Status"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as RfqStatus | '')}
          >
            <option value="">All</option>
            <option value="OPEN">{t('rfqStatusOpen')}</option>
            <option value="QUOTED">{t('rfqStatusQuoted')}</option>
            <option value="ACCEPTED">{t('rfqStatusAccepted')}</option>
            <option value="DECLINED">{t('rfqStatusDeclined')}</option>
            <option value="CANCELLED">{t('rfqStatusCancelled')}</option>
            <option value="EXPIRED">{t('rfqStatusExpired')}</option>
          </SelectField>
        </header>

        {notice ? (
          <div style={{ padding: '12px 16px', borderRadius: 12, background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>
            {notice}
          </div>
        ) : null}
        {errorMessage ? (
          <div role="alert" style={{ padding: '12px 16px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>
            {errorMessage}
          </div>
        ) : null}

        {authLoading || loadingRfqs ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="40%" />
            <Skeleton height={90} />
          </div>
        ) : authError ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12, borderColor: '#FECACA', background: '#FEF2F2' }}>
            <div className="dk-h3" style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} aria-hidden="true" />
              Could not load your quotation requests
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {authError}
            </p>
          </div>
        ) : !canRead ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12, borderColor: '#FECACA', background: '#FEF2F2' }}>
            <div className="dk-h3" style={{ margin: 0, color: '#B91C1C', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldAlert size={18} aria-hidden="true" />
              {t('accessDeniedTitle')}
            </div>
            <p className="dk-caption" style={{ margin: 0, color: '#7F1D1D' }}>
              {t('accessDeniedBody')} Required permission: <code>quotes.read</code>.
            </p>
          </div>
        ) : rfqs.length === 0 ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <EmptyState title={t('noRfqsYet')} body="Send a quotation request from any supplier storefront." />
            <Link href="/wholesale" className="dk-btn dk-btn-primary dk-btn-sm" style={{ width: 'fit-content' }}>
              <Truck size={14} aria-hidden="true" style={{ marginRight: 6 }} />
              {t('browseSuppliers')}
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {rfqs.map((rfq) => {
              const canDecide = rfq.status === 'OPEN' || rfq.status === 'QUOTED';
              return (
                <article key={rfq.id} className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <h2 className="dk-h3" style={{ margin: 0 }}>
                        {rfq.productName}
                      </h2>
                      <p className="dk-caption" style={{ margin: '2px 0 0' }}>
                        {t('supplierLabel')}: {rfq.supplierName} · {t('quantityLabel')}: {rfq.quantity}
                        {rfq.targetUnitPrice !== null
                          ? ` · ${t('targetPriceLabel')}: ${formatMoney(rfq.targetUnitPrice, rfq.currency)}`
                          : ''}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="dk-badge dk-badge-wholesale">{t(RFQ_STATUS_LABEL[rfq.status])}</span>
                      <span className="dk-badge">{t('offersReceived')}: {rfq.quotations.length}</span>
                      {rfq.expiresAt ? (
                        <span className="dk-badge">
                          {t('validUntilLabel')}: {new Date(rfq.expiresAt).toLocaleDateString('en-US')}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {rfq.quotations.length === 0 ? (
                    <p className="dk-caption" style={{ margin: 0 }}>
                      Awaiting supplier response.
                    </p>
                  ) : (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {rfq.quotations.map((q) => (
                        <div
                          key={q.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 12,
                            flexWrap: 'wrap',
                            padding: 12,
                            borderRadius: 10,
                            border: '1px solid #E2E8F0',
                          }}
                        >
                          <div style={{ display: 'grid', gap: 2 }}>
                            <span style={{ fontWeight: 700, color: '#064E3B' }}>
                              {formatMoney(q.unitPrice, q.currency)} × {q.quantity} = {formatMoney(q.totalPrice, q.currency)}
                            </span>
                            {q.message ? <span className="dk-caption">{q.message}</span> : null}
                            {q.validUntil ? (
                              <span className="dk-caption">
                                {t('validUntilLabel')}: {new Date(q.validUntil).toLocaleDateString('en-US')}
                              </span>
                            ) : null}
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <span className="dk-badge">{t(QUOTATION_STATUS_LABEL[q.status])}</span>
                            {q.status === 'PENDING' && canDecide ? (
                              <>
                                <Button
                                  variant="primary"
                                  size="sm"
                                  loading={busyId === q.id}
                                  onClick={() => void decide(q.id, 'ACCEPTED')}
                                >
                                  {t('acceptQuotation')}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  disabled={busyId === q.id}
                                  onClick={() => void decide(q.id, 'DECLINED')}
                                >
                                  {t('declineQuotation')}
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {canDecide ? (
                    <div>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={busyId === rfq.id}
                        onClick={() => void cancelRfq(rfq.id)}
                      >
                        {t('cancel')}
                      </Button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
