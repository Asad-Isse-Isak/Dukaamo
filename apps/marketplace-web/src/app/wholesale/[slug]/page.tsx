'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Calculator,
  Info,
  Mail,
  MapPin,
  Package,
  Phone,
  ShoppingBag,
  Store,
  Truck,
} from 'lucide-react';
import type {
  ProductQuoteDto,
  ProductSummaryDto,
  SupplierDetailDto,
} from '@dukaamo/types';
import { Button, ChannelBadge, EmptyState, SelectField, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { translate, type MessageKey } from '@dukaamo/shared';
import { DukaamoApiError } from '@dukaamo/api-client';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';

type Channel = 'wholesale' | 'retail';

function formatMoney(value: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
}

export default function WholesaleSupplierStorefrontPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params?.slug === 'string' ? params.slug : '';

  const t = useCallback((key: MessageKey) => translate('en', key), []);

  const [loading, setLoading] = useState(true);
  const [supplier, setSupplier] = useState<SupplierDetailDto | null>(null);
  const [supplierError, setSupplierError] = useState<string | null>(null);

  const [channel, setChannel] = useState<Channel>('wholesale');
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);

  const [selected, setSelected] = useState<ProductSummaryDto | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [quote, setQuote] = useState<ProductQuoteDto | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const [targetPrice, setTargetPrice] = useState('');
  const [rfqMessage, setRfqMessage] = useState('');
  const [rfqExpiryDays, setRfqExpiryDays] = useState('7');
  const [rfqSubmitting, setRfqSubmitting] = useState(false);
  const [rfqNotice, setRfqNotice] = useState<string | null>(null);
  const [rfqError, setRfqError] = useState<string | null>(null);
  const [requiresAuth, setRequiresAuth] = useState(false);

  // ── Load supplier profile + catalogue ────────────────────────────────────
  useEffect(() => {
    if (!slug) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    marketplaceApi
      .getWholesaleSupplier(slug)
      .then((res) => {
        if (!active) return;
        setSupplier(res);
        setSupplierError(null);
        setChannel(res.supportsWholesale ? 'wholesale' : 'retail');
      })
      .catch((err) => {
        if (!active) return;
        setSupplier(null);
        setSupplierError(extractErrorMessage(err, 'Verified supplier not found'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!slug || !supplier) return;
    let active = true;
    setProductsLoading(true);
    marketplaceApi
      .listSupplierProducts(slug, { channel, limit: 60 })
      .then((res) => {
        if (!active) return;
        setProducts(res.items);
      })
      .catch(() => {
        if (active) setProducts([]);
      })
      .finally(() => {
        if (active) setProductsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, supplier, channel]);

  // ── Server-authoritative quote (recomputed whenever qty/product changes) ──
  const loadQuote = useCallback(
    async (product: ProductSummaryDto, qty: number) => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const res = await marketplaceApi.quoteProduct(product.id, {
          channel,
          quantity: qty,
        });
        setQuote(res);
      } catch (error) {
        setQuote(null);
        setQuoteError(extractErrorMessage(error, 'Unable to price this quantity'));
      } finally {
        setQuoteLoading(false);
      }
    },
    [channel],
  );

  useEffect(() => {
    if (!selected) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setQuote(null);
      setQuoteError(null);
      return;
    }
    const timer = setTimeout(() => {
      void loadQuote(selected, Math.floor(qty));
    }, 350);
    return () => clearTimeout(timer);
  }, [selected, quantity, loadQuote]);

  function selectProduct(product: ProductSummaryDto) {
    setSelected(product);
    setQuote(null);
    setQuoteError(null);
    setRfqNotice(null);
    setRfqError(null);
    setRequiresAuth(false);
    setTargetPrice('');
    setRfqMessage('');
    const suggested =
      channel === 'wholesale' && product.wholesaleMinQty ? product.wholesaleMinQty : 1;
    setQuantity(String(suggested));
  }

  const channelToggle = useMemo(() => {
    if (!supplier) return [];
    const options: Array<{ value: Channel; label: string }> = [];
    if (supplier.supportsWholesale) options.push({ value: 'wholesale', label: t('wholesale') });
    if (supplier.supportsRetail) options.push({ value: 'retail', label: t('retail') });
    return options;
  }, [supplier, t]);

  async function submitRfq() {
    if (!selected) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setRfqError('Enter a valid quantity');
      return;
    }
    setRfqSubmitting(true);
    setRfqError(null);
    setRfqNotice(null);
    setRequiresAuth(false);
    try {
      const target = targetPrice.trim() ? Number(targetPrice) : undefined;
      await marketplaceApi.createRfq({
        productId: selected.id,
        quantity: Math.floor(qty),
        ...(target !== undefined && Number.isFinite(target) ? { targetUnitPrice: target } : {}),
        ...(rfqMessage.trim() ? { message: rfqMessage.trim() } : {}),
        ...(rfqExpiryDays.trim() ? { expiresInDays: Number(rfqExpiryDays) } : {}),
      });
      setRfqNotice(t('rfqCreatedNotice'));
      setRfqMessage('');
      setTargetPrice('');
    } catch (error) {
      if (error instanceof DukaamoApiError && (error.status === 401 || error.status === 403)) {
        setRequiresAuth(true);
      }
      setRfqError(extractErrorMessage(error, 'Could not send your request'));
    } finally {
      setRfqSubmitting(false);
    }
  }

  return (
    <main style={{ minHeight: '100vh', background: '#F8FAFC' }}>
      <section style={{ maxWidth: 1180, margin: '0 auto', padding: '28px 24px 48px', display: 'grid', gap: 20 }}>
        {loading ? (
          <Skeleton height={200} />
        ) : !supplier ? (
          <EmptyState title="Supplier unavailable" body={supplierError ?? 'This supplier is not published or verified.'} />
        ) : (
          <>
            {/* Supplier hero */}
            <div
              className="dk-card"
              style={{
                padding: 24,
                background: 'linear-gradient(135deg, #064E3B 0%, #047857 100%)',
                color: '#FFFFFF',
                display: 'grid',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div style={{ width: 56, height: 56, borderRadius: 16, background: 'rgba(255,255,255,0.16)', display: 'grid', placeItems: 'center' }}>
                    <Store size={28} aria-hidden="true" />
                  </div>
                  <div>
                    <h1 className="dk-h1" style={{ margin: 0, color: '#FFFFFF' }}>
                      {supplier.displayName}
                    </h1>
                    {supplier.tagline ? (
                      <p style={{ margin: '4px 0 0', fontSize: 14, opacity: 0.9 }}>{supplier.tagline}</p>
                    ) : null}
                  </div>
                </div>
                {supplier.isVerified ? <VerifiedBadge label={t('verifiedSupplier')} /> : null}
              </div>

              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <MapPin size={14} aria-hidden="true" />
                  {supplier.city}, {supplier.region}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Package size={14} aria-hidden="true" />
                  {supplier.wholesaleProductCount} {t('wholesaleProductsCountLabel')}
                </span>
                {supplier.contactPhone ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Phone size={14} aria-hidden="true" />
                    {supplier.contactPhone}
                  </span>
                ) : null}
                {supplier.contactEmail ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Mail size={14} aria-hidden="true" />
                    {supplier.contactEmail}
                  </span>
                ) : null}
                {supplier.supportsWholesale ? <ChannelBadge channel="wholesale" /> : null}
                {supplier.supportsRetail ? <ChannelBadge channel="retail" /> : null}
              </div>

              {supplier.description ? (
                <p style={{ margin: 0, fontSize: 14, opacity: 0.92, maxWidth: 720 }}>{supplier.description}</p>
              ) : null}
            </div>

            {/* Channel tabs */}
            <div className="dk-card" style={{ padding: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Truck size={18} color="#064E3B" aria-hidden="true" />
              {channelToggle.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`dk-btn dk-btn-sm ${channel === opt.value ? 'dk-btn-primary' : 'dk-btn-secondary'}`}
                  onClick={() => setChannel(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
              <span className="dk-caption" style={{ marginLeft: 'auto' }}>
                {channel === 'wholesale'
                  ? 'Bulk pricing tiers are applied by the server for every quantity.'
                  : 'Retail pricing is shown per unit.'}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: selected ? 'minmax(0, 1.6fr) minmax(320px, 1fr)' : '1fr', gap: 20, alignItems: 'start' }}>
              {/* Catalogue */}
              <div style={{ display: 'grid', gap: 14 }}>
                {productsLoading ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
                    <Skeleton height={190} />
                    <Skeleton height={190} />
                    <Skeleton height={190} />
                  </div>
                ) : products.length === 0 ? (
                  <EmptyState title="No products" body="This supplier has no published products in the selected channel yet." />
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14 }}>
                    {products.map((product) => {
                      const isActive = selected?.id === product.id;
                      const unitPrice = channel === 'wholesale' ? product.wholesalePrice : product.retailPrice;
                      return (
                        <article
                          key={product.id}
                          className="dk-card"
                          style={{
                            padding: 14,
                            display: 'grid',
                            gap: 8,
                            borderColor: isActive ? '#10B981' : undefined,
                            boxShadow: isActive ? '0 0 0 2px rgba(16,185,129,0.35)' : undefined,
                          }}
                        >
                          <div
                            style={{
                              height: 120,
                              borderRadius: 12,
                              background: '#F8FAFC',
                              border: '1px solid #E2E8F0',
                              display: 'grid',
                              placeItems: 'center',
                              color: '#064E3B',
                            }}
                          >
                            <ShoppingBag size={26} aria-hidden="true" />
                          </div>
                          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: '#0F172A' }}>{product.name}</h3>
                          {product.category ? (
                            <p className="dk-caption" style={{ margin: 0 }}>
                              {product.category.nameEn}
                            </p>
                          ) : null}
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                            {typeof unitPrice === 'number' ? (
                              <span className="dk-price">{formatMoney(unitPrice, product.currency)}</span>
                            ) : (
                              <span className="dk-caption">{t('requestQuote')}</span>
                            )}
                            {channel === 'wholesale' && product.wholesaleMinQty ? (
                              <span className="dk-badge dk-badge-wholesale">
                                {t('minOrderQtyLabel')} {product.wholesaleMinQty}
                              </span>
                            ) : null}
                          </div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {product.supportsWholesale && !product.supportsRetail ? (
                              <span className="dk-badge dk-badge-wholesale">{t('wholesaleOnlyLabel')}</span>
                            ) : null}
                            {product.supportsRetail && !product.supportsWholesale ? (
                              <span className="dk-badge dk-badge-retail">{t('retailOnlyLabel')}</span>
                            ) : null}
                            <span className="dk-badge">
                              {t('availableQuantityLabel')}: {product.availableQty}
                            </span>
                          </div>
                          <Button
                            variant={isActive ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => selectProduct(product)}
                          >
                            <Calculator size={15} aria-hidden="true" style={{ marginRight: 6 }} />
                            {t('quoteCalculator')}
                          </Button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Quote + RFQ panel */}
              {selected ? (
                <aside className="dk-card" style={{ padding: 20, display: 'grid', gap: 14, position: 'sticky', top: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <h2 className="dk-h3" style={{ margin: 0 }}>
                        {selected.name}
                      </h2>
                      <p className="dk-caption" style={{ margin: '2px 0 0' }}>
                        {t('quoteCalculator')}
                      </p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setSelected(null)} aria-label="Close panel">
                      ×
                    </Button>
                  </div>

                  <TextField
                    id="quote-qty"
                    label={t('quantityLabel')}
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    helperText={
                      channel === 'wholesale' && selected.wholesaleMinQty
                        ? `${t('minOrderQtyLabel')}: ${selected.wholesaleMinQty}`
                        : undefined
                    }
                  />

                  {quoteError ? (
                    <div role="alert" className="dk-error-text">
                      {quoteError}
                    </div>
                  ) : null}

                  {quoteLoading ? (
                    <Skeleton height={120} />
                  ) : quote ? (
                    <div style={{ display: 'grid', gap: 8, padding: 14, borderRadius: 12, background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                      <Row label={t('unitPriceLabel')} value={formatMoney(quote.unitPrice, quote.currency)} strong />
                      <Row label={t('subtotalLabel')} value={formatMoney(quote.subtotal, quote.currency)} strong />
                      {quote.bulkDiscountPercent > 0 ? (
                        <Row label={t('bulkDiscountLabel')} value={`${quote.bulkDiscountPercent.toFixed(2)}%`} />
                      ) : null}
                      <Row label={t('minOrderQtyLabel')} value={String(quote.minOrderQty)} />
                      <Row label={t('availableQuantityLabel')} value={String(quote.availableQty)} />
                      {!quote.inStock ? (
                        <span className="dk-badge" style={{ background: '#FEF2F2', color: '#B91C1C' }}>
                          {t('notEnoughStock')}
                        </span>
                      ) : null}
                      {quote.tierTable.length > 0 ? (
                        <div style={{ marginTop: 4 }}>
                          <p className="dk-label" style={{ margin: '0 0 4px' }}>
                            {t('wholesale')} {t('unitPriceLabel')}
                          </p>
                          <div style={{ display: 'grid', gap: 2, fontSize: 12 }}>
                            {quote.tierTable.map((tier, index) => (
                              <div key={index} style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                                <span>
                                  {tier.minQty}
                                  {tier.maxQty ? `–${tier.maxQty}` : '+'}
                                </span>
                                <span>{formatMoney(tier.unitPrice, quote.currency)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {/* RFQ */}
                  <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: 12, display: 'grid', gap: 10 }}>
                    <h3 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Info size={16} color="#064E3B" aria-hidden="true" />
                      {t('requestQuotation')}
                    </h3>

                    <TextField
                      id="rfq-target"
                      label={t('targetPriceLabel')}
                      type="number"
                      min={0}
                      step="0.01"
                      value={targetPrice}
                      onChange={(event) => setTargetPrice(event.target.value)}
                    />
                    <TextField
                      id="rfq-message"
                      label={t('rfqMessageLabel')}
                      value={rfqMessage}
                      onChange={(event) => setRfqMessage(event.target.value)}
                    />
                    <SelectField
                      id="rfq-expiry"
                      label={t('rfqExpiryLabel')}
                      value={rfqExpiryDays}
                      onChange={(event) => setRfqExpiryDays(event.target.value)}
                    >
                      <option value="3">3</option>
                      <option value="7">7</option>
                      <option value="14">14</option>
                      <option value="30">30</option>
                    </SelectField>

                    {rfqNotice ? (
                      <div className="dk-badge dk-badge-verified" style={{ justifyContent: 'center' }}>
                        <BadgeCheck size={14} aria-hidden="true" />
                        {rfqNotice}
                      </div>
                    ) : null}
                    {requiresAuth ? (
                      <div role="alert" style={{ fontSize: 13, color: '#B45309' }}>
                        Please{' '}
                        <Link href="/auth/login" style={{ color: '#064E3B', fontWeight: 600 }}>
                          sign in
                        </Link>{' '}
                        to send a quotation request.
                      </div>
                    ) : null}
                    {rfqError && !requiresAuth ? (
                      <div role="alert" className="dk-error-text">
                        {rfqError}
                      </div>
                    ) : null}

                    <Button variant="primary" loading={rfqSubmitting} onClick={() => void submitRfq()}>
                      {t('submitRfq')}
                    </Button>
                  </div>
                </aside>
              ) : null}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
      <span style={{ fontSize: 13, color: '#475569' }}>{label}</span>
      <span style={{ fontSize: strong ? 16 : 13, fontWeight: strong ? 700 : 600, color: '#064E3B' }}>{value}</span>
    </div>
  );
}
