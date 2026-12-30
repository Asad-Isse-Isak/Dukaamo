'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type {
  QuotationStatus,
  RfqRequestDto,
  RfqStatus,
} from '@dukaamo/types';
import { Button, EmptyState, SelectField, Sidebar, Skeleton, TextField } from '@dukaamo/ui';
import { hasPermission, translate, type MessageKey } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { useRequireAuth } from '../../../lib/use-require-auth';
import { buildSellerNav, DashboardAuthGate } from '../../../components/dashboard-shell';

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

export default function SellerRfqInboxPage() {
  const t = useCallback((key: Parameters<typeof translate>[1]) => translate('en', key), []);

  const { loading: authLoading, user, access, error: authError } = useRequireAuth();
  const [loadingRfqs, setLoadingRfqs] = useState(false);
  const [rfqs, setRfqs] = useState<RfqRequestDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<RfqStatus | ''>('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [respondTo, setRespondTo] = useState<string | null>(null);
  const [quotationPrice, setQuotationPrice] = useState('');
  const [quotationQty, setQuotationQty] = useState('');
  const [quotationMessage, setQuotationMessage] = useState('');
  const [quotationValidDays, setQuotationValidDays] = useState('7');
  const [submitting, setSubmitting] = useState(false);

  const canRead = hasPermission(access, 'quotes.read');
  const canRespond = hasPermission(access, 'quotes.respond');

  const loadRfqs = useCallback(async () => {
    setLoadingRfqs(true);
    try {
      const res = await marketplaceApi.listSupplierRfqs({
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 50,
      });
      setRfqs(res.items);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load quotation requests'));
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

  function openRespond(rfq: RfqRequestDto) {
    setRespondTo(rfq.id);
    setQuotationPrice(
      rfq.targetUnitPrice !== null ? String(rfq.targetUnitPrice) : '',
    );
    setQuotationQty(String(rfq.quantity));
    setQuotationMessage('');
    setQuotationValidDays('7');
    setErrorMessage(null);
    setNotice(null);
  }

  async function submitQuotation(rfq: RfqRequestDto) {
    const price = Number(quotationPrice);
    const qty = Number(quotationQty);
    if (!Number.isFinite(price) || price <= 0) {
      setErrorMessage('Enter a valid unit price');
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setErrorMessage('Enter a valid quantity');
      return;
    }
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await marketplaceApi.createQuotation(rfq.id, {
        unitPrice: price,
        quantity: Math.floor(qty),
        ...(quotationMessage.trim() ? { message: quotationMessage.trim() } : {}),
        ...(quotationValidDays.trim() ? { validForDays: Number(quotationValidDays) } : {}),
      });
      setNotice(`Quotation sent for "${rfq.productName}".`);
      setRespondTo(null);
      await loadRfqs();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to send quotation'));
    } finally {
      setSubmitting(false);
    }
  }

  async function withdraw(quotationId: string) {
    setErrorMessage(null);
    setNotice(null);
    try {
      await marketplaceApi.withdrawQuotation(quotationId);
      setNotice('Quotation withdrawn.');
      await loadRfqs();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to withdraw quotation'));
    }
  }

  const sidebarItems = useMemo(
    () => buildSellerNav('/seller/rfqs', access),
    [access],
  );

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <div className="dk-shell">
      <Sidebar title={translate('en', 'sellerCenter')} items={sidebarItems} />
      <main className="dk-dash-main">
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>
              {t('rfqInbox')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0' }}>
              Review buyer quotation requests and respond with your offer (`quotes.read` / `quotes.respond`).
            </p>
          </div>
          <SelectField
            id="rfq-status-filter"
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
          <EmptyState title={t('noRfqsYet')} body="New buyer quotation requests will appear here." />
        ) : (
          <div style={{ display: 'grid', gap: 14 }}>
            {rfqs.map((rfq) => {
              const ownQuotation = rfq.quotations.find((q) => q.status === 'PENDING' || q.status === 'ACCEPTED');
              return (
                <article key={rfq.id} className="dk-card" style={{ padding: 18, display: 'grid', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <h2 className="dk-h3" style={{ margin: 0 }}>
                        {rfq.productName}
                      </h2>
                      <p className="dk-caption" style={{ margin: '2px 0 0' }}>
                        {rfq.variantName ? `${rfq.variantName} · ` : ''}
                        {t('quantityLabel')}: {rfq.quantity}
                        {rfq.targetUnitPrice !== null
                          ? ` · ${t('targetPriceLabel')}: ${formatMoney(rfq.targetUnitPrice, rfq.currency)}`
                          : ''}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="dk-badge dk-badge-wholesale">{t(RFQ_STATUS_LABEL[rfq.status])}</span>
                      {rfq.expiresAt ? (
                        <span className="dk-badge">
                          {t('validUntilLabel')}: {new Date(rfq.expiresAt).toLocaleDateString('en-US')}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {rfq.message ? (
                    <p className="dk-caption" style={{ margin: 0, padding: 10, borderRadius: 10, background: '#F8FAFC' }}>
                      {rfq.message}
                    </p>
                  ) : null}

                  {rfq.quotations.length === 0 ? (
                    <p className="dk-caption" style={{ margin: 0 }}>
                      {t('noRfqsYet')}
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
                            padding: 10,
                            borderRadius: 10,
                            border: '1px solid #E2E8F0',
                          }}
                        >
                          <div style={{ display: 'grid', gap: 2 }}>
                            <span style={{ fontWeight: 700, color: '#064E3B' }}>
                              {formatMoney(q.unitPrice, q.currency)} × {q.quantity} = {formatMoney(q.totalPrice, q.currency)}
                            </span>
                            {q.message ? <span className="dk-caption">{q.message}</span> : null}
                          </div>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <span className="dk-badge">{t(QUOTATION_STATUS_LABEL[q.status])}</span>
                            {q.status === 'PENDING' && canRespond ? (
                              <Button variant="ghost" size="sm" onClick={() => void withdraw(q.id)}>
                                {t('withdrawQuotation')}
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {canRespond && (rfq.status === 'OPEN' || rfq.status === 'QUOTED') && !ownQuotation ? (
                    respondTo === rfq.id ? (
                      <div style={{ display: 'grid', gap: 10, padding: 14, borderRadius: 12, background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                          <TextField
                            id={`q-price-${rfq.id}`}
                            label={t('quotationUnitPriceLabel')}
                            type="number"
                            min={0}
                            step="0.01"
                            value={quotationPrice}
                            onChange={(event) => setQuotationPrice(event.target.value)}
                          />
                          <TextField
                            id={`q-qty-${rfq.id}`}
                            label={t('quantityLabel')}
                            type="number"
                            min={1}
                            value={quotationQty}
                            onChange={(event) => setQuotationQty(event.target.value)}
                          />
                          <SelectField
                            id={`q-valid-${rfq.id}`}
                            label={t('quotationValidDaysLabel')}
                            value={quotationValidDays}
                            onChange={(event) => setQuotationValidDays(event.target.value)}
                          >
                            <option value="3">3</option>
                            <option value="7">7</option>
                            <option value="14">14</option>
                            <option value="30">30</option>
                          </SelectField>
                        </div>
                        <TextField
                          id={`q-message-${rfq.id}`}
                          label={t('quotationMessageLabel')}
                          value={quotationMessage}
                          onChange={(event) => setQuotationMessage(event.target.value)}
                        />
                        <div style={{ display: 'flex', gap: 8 }}>
                          <Button variant="primary" loading={submitting} onClick={() => void submitQuotation(rfq)}>
                            {t('respondWithQuotation')}
                          </Button>
                          <Button variant="ghost" onClick={() => setRespondTo(null)}>
                            {t('cancel')}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <Button variant="primary" size="sm" onClick={() => openRespond(rfq)}>
                          {t('respondWithQuotation')}
                        </Button>
                      </div>
                    )
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
