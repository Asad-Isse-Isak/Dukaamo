'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { CreditCard, MapPin, Package, ShieldCheck, ShoppingBag } from 'lucide-react';
import type { AddressDto, CartDto, PromotionValidationDto, PublicPaymentConfigDto } from '@dukaamo/types';
import { EmptyState, Skeleton } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { DashboardAuthGate } from '../../components/dashboard-shell';
import { useMarketplaceChrome } from '../../components/marketplace-chrome';
import { useRequireAuth } from '../../lib/use-require-auth';
import { extractErrorMessage, marketplaceApi } from '../../lib/auth-client';

export default function CheckoutPage() {
  const router = useRouter();
  const { loading: authLoading, user, error: authError } = useRequireAuth();
  const { locale, refreshCartCount } = useMarketplaceChrome();
  const [cart, setCart] = useState<CartDto | null>(null);
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [note, setNote] = useState('');
  const [payWithWaafipay, setPayWithWaafipay] = useState(true);
  const [payerNumber, setPayerNumber] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponResult, setCouponResult] = useState<PromotionValidationDto | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [paymentConfig, setPaymentConfig] = useState<PublicPaymentConfigDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [cartRes, addressList, configRes] = await Promise.all([
        marketplaceApi.getCart(),
        marketplaceApi.listAddresses(),
        marketplaceApi.getPublicPaymentConfig().catch(() => null),
      ]);
      setCart(cartRes);
      setAddresses(addressList);
      setPaymentConfig(configRes);
      const def = addressList.find((a) => a.isDefault) ?? addressList[0];
      setSelectedAddressId((prev) => prev || (def?.id ?? ''));
      if (def?.phone) {
        setPayerNumber((prev) => prev || def.phone);
      }
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, translate(locale, 'ordersLoadError')));
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    if (!user) return;
    void loadData();
  }, [user, loadData]);

  const placeOrder = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setPlacing(true);
      setErrorMessage(null);
      try {
        const appliedCode = couponResult?.valid ? couponResult.code : undefined;
        const result = await marketplaceApi.checkoutCart({
          ...(selectedAddressId ? { deliveryAddressId: selectedAddressId } : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(appliedCode ? { couponCode: appliedCode } : {}),
        });
        void refreshCartCount();

        if (payWithWaafipay && result.orders.length > 0) {
          await Promise.allSettled(
            result.orders.map((order) =>
              marketplaceApi.initiateOrderPayment(order.id, {
                provider: 'WAAFIPAY',
                ...(payerNumber.trim() ? { payerNumber: payerNumber.trim() } : {}),
              }),
            ),
          );
        }

        const firstOrderId = result.orders[0]?.id;
        router.push(firstOrderId ? `/orders/${firstOrderId}` : '/orders');
      } catch (error) {
        setErrorMessage(extractErrorMessage(error, translate(locale, 'ordersLoadError')));
      } finally {
        setPlacing(false);
      }
    },
    [couponResult, locale, note, payerNumber, payWithWaafipay, refreshCartCount, router, selectedAddressId],
  );

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <main style={{ minHeight: '70vh', background: '#F5F9F7' }}>
      <section
        className="dk-marketplace-container"
        style={{ paddingTop: 28, paddingBottom: 48, display: 'grid', gap: 22, maxWidth: 980 }}
      >
        <div
          style={{
            borderRadius: 22,
            background: 'linear-gradient(125deg, #EEF5F2 0%, #F9FCFA 100%)',
            border: '1px solid #E1EBE6',
            padding: 'clamp(20px, 3vw, 28px)',
            display: 'grid',
            gap: 6,
          }}
        >
          <span className="dk-eyebrow">SECURE CHECKOUT</span>
          <h1 className="dk-section-title" style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 10 }}>
            <CreditCard size={24} color="#0E5A43" aria-hidden="true" />
            {t('checkoutTitle')}
          </h1>
          <p style={{ margin: 0, fontSize: 13.5, color: '#536760' }}>
            Totals, bulk discounts, and stock are verified authoritatively on the server when you place your order.
          </p>
        </div>

        {errorMessage ? (
          <div role="alert" style={{ padding: 16, borderRadius: 14, border: '1px solid #FECACA', background: '#FEF2F2', color: '#B91C1C', fontSize: 13.5 }}>
            {errorMessage}
          </div>
        ) : null}

        {loading ? (
          <div style={{ display: 'grid', gap: 12 }}>
            <Skeleton height={120} />
            <Skeleton height={200} />
          </div>
        ) : cart && cart.groups.length > 0 ? (
          <form onSubmit={placeOrder} style={{ display: 'grid', gap: 18 }}>
            {/* Delivery Address */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B', display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={18} color="#0E5A43" aria-hidden="true" />
                {t('orderDeliveryLabel')}
              </h2>
              {addresses.length === 0 ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  <p style={{ margin: 0, fontSize: 13.5, color: '#5D6F68' }}>{t('checkoutNoAddress')}</p>
                  <Link href="/account/profile" className="dk-pill-btn dk-pill-btn-primary" style={{ width: 'fit-content', padding: '10px 20px', fontSize: 13 }}>
                    {t('addNewAddress')}
                  </Link>
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>
                  {addresses.map((address) => {
                    const selected = selectedAddressId === address.id;
                    return (
                      <label
                        key={address.id}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          padding: 14,
                          borderRadius: 14,
                          border: selected ? '2px solid #0E5A43' : '1px solid #E2ECE7',
                          background: selected ? '#F2F8F5' : '#FFFFFF',
                          cursor: 'pointer',
                        }}
                      >
                        <input
                          type="radio"
                          name="deliveryAddress"
                          value={address.id}
                          checked={selected}
                          onChange={() => setSelectedAddressId(address.id)}
                          style={{ marginTop: 3 }}
                        />
                        <span style={{ display: 'grid', gap: 2 }}>
                          <strong style={{ color: '#10201B', fontSize: 14 }}>
                            {address.label}
                            {address.isDefault ? ` · ${t('defaultAddress')}` : ''}
                          </strong>
                          <span style={{ fontSize: 13, color: '#334155' }}>
                            {address.recipientName} · {address.phone}
                          </span>
                          <span style={{ fontSize: 13, color: '#5D6F68' }}>
                            {address.streetAddress}
                            {address.district ? `, ${address.district}` : ''} · {address.city}, {address.region}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Order Items by Seller */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B', display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShoppingBag size={18} color="#0E5A43" aria-hidden="true" />
                {t('orderItemsLabel')}
              </h2>
              {cart.groups.map((group) => (
                <div key={group.businessId} style={{ display: 'grid', gap: 8, paddingTop: 10, borderTop: '1px solid #E5EFEA' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12.5, color: '#5D6F68' }}>
                      {t('perSellerLabel')} <strong style={{ color: '#10201B' }}>{group.businessName}</strong>
                    </span>
                    <strong style={{ color: '#0E5A43' }}>{cart.currency} {group.subtotal.toFixed(2)}</strong>
                  </div>
                  {group.items.map((item) => (
                    <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, color: '#2C3E37' }}>
                        <Package size={15} color="#0E5A43" aria-hidden="true" />
                        {item.name} × {item.quantity}
                      </span>
                      <span style={{ fontWeight: 700, color: '#0E5A43', fontSize: 13.5 }}>
                        {cart.currency} {item.subtotal.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* Payment Method (WaafiPay Escrow) */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#10201B', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldCheck size={18} color="#0E5A43" aria-hidden="true" />
                  {t('paymentMethodLabel')}
                </h2>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {paymentConfig?.waafipay.mode === 'sandbox' ? (
                    <span
                      className="dk-badge"
                      style={{
                        background: '#FEF3C7',
                        color: '#92400E',
                        border: '1px solid #FDE68A',
                        fontWeight: 700,
                      }}
                    >
                      Sandbox Mode
                    </span>
                  ) : null}
                  <span className="dk-badge dk-badge-verified">Escrow Protected</span>
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  padding: 14,
                  borderRadius: 14,
                  border: payWithWaafipay ? '2px solid #0E5A43' : '1px solid #E2ECE7',
                  background: payWithWaafipay ? '#F2F8F5' : '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="paymentMode"
                  checked={payWithWaafipay}
                  onChange={() => setPayWithWaafipay(true)}
                  style={{ marginTop: 3 }}
                />
                <span style={{ display: 'grid', gap: 4, flex: 1 }}>
                  <strong style={{ color: '#10201B', fontSize: 14 }}>{t('paymentProviderWaafipay')}</strong>
                  <span style={{ fontSize: 12.5, color: '#536760' }}>
                    {t('escrowNotice')}
                    {paymentConfig?.waafipay.sandboxSimulationEnabled
                      ? ' In Sandbox mode you will be prompted to simulate Approve / Decline on the next screen.'
                      : ''}
                  </span>
                  {payWithWaafipay ? (
                    <input
                      className="dk-input"
                      inputMode="tel"
                      placeholder="+252 6X XXX XXXX"
                      value={payerNumber}
                      onChange={(e) => setPayerNumber(e.target.value)}
                      style={{ marginTop: 6, maxWidth: 320 }}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : null}
                </span>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: 14,
                  borderRadius: 14,
                  border: !payWithWaafipay ? '2px solid #0E5A43' : '1px solid #E2ECE7',
                  background: !payWithWaafipay ? '#F2F8F5' : '#FFFFFF',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="paymentMode"
                  checked={!payWithWaafipay}
                  onChange={() => setPayWithWaafipay(false)}
                />
                <span style={{ fontSize: 13.5, fontWeight: 600, color: '#10201B' }}>
                  Place order now &amp; pay from Order Details page
                </span>
              </label>
            </div>

            {/* Promo / Coupon Check */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 10 }}>
              <label htmlFor="checkout-coupon" style={{ fontWeight: 700, fontSize: 14, color: '#10201B' }}>
                Promo / Coupon Code (optional)
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  id="checkout-coupon"
                  className="dk-input"
                  value={couponCode}
                  onChange={(e) => {
                    setCouponCode(e.target.value.toUpperCase());
                    setCouponResult(null);
                  }}
                  placeholder="e.g. RAMADAN10"
                  style={{ maxWidth: 260 }}
                />
                <button
                  type="button"
                  className="dk-pill-btn dk-pill-btn-outline"
                  disabled={checkingCoupon || !couponCode.trim()}
                  onClick={() => {
                    setCheckingCoupon(true);
                    void marketplaceApi
                      .validatePromotion({ code: couponCode.trim(), orderAmount: cart.subtotal })
                      .then((res) => setCouponResult(res))
                      .catch(() => setCouponResult({ valid: false, code: couponCode.trim(), discountAmount: 0, finalAmount: cart.subtotal, reason: 'Could not validate coupon' }))
                      .finally(() => setCheckingCoupon(false));
                  }}
                  style={{ padding: '0 18px', minHeight: 40, fontSize: 13 }}
                >
                  {checkingCoupon ? 'Checking…' : 'Apply'}
                </button>
              </div>
              {couponResult ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12.5, fontWeight: 600, color: couponResult.valid ? '#065F46' : '#B91C1C' }}>
                  <span>
                    {couponResult.valid
                      ? `Coupon ${couponResult.code} applied: -${cart.currency} ${couponResult.discountAmount.toFixed(2)}${couponResult.title ? ` (${couponResult.title})` : ''}`
                      : couponResult.reason ?? 'Invalid coupon'}
                  </span>
                  {couponResult.valid ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCouponCode('');
                        setCouponResult(null);
                      }}
                      style={{
                        border: 0,
                        background: 'transparent',
                        color: '#B91C1C',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        textDecoration: 'underline',
                        padding: 0,
                      }}
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Order Note */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 10 }}>
              <label htmlFor="checkout-note" style={{ fontWeight: 700, fontSize: 14, color: '#10201B' }}>
                {t('checkoutNoteLabel')}
              </label>
              <textarea
                id="checkout-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                rows={3}
                className="dk-input"
                style={{ padding: 12, resize: 'vertical', minHeight: 86 }}
              />
            </div>

            {/* Total & Submit */}
            <div className="dk-dash-card" style={{ display: 'grid', gap: 12 }}>
              {couponResult?.valid && couponResult.discountAmount > 0 ? (
                <div style={{ display: 'grid', gap: 6, paddingBottom: 10, borderBottom: '1px solid #E5EFEA', fontSize: 13.5 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#536760' }}>
                    <span>{t('orderSubtotalLabel')}</span>
                    <span>{cart.currency} {cart.subtotal.toFixed(2)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#065F46', fontWeight: 700 }}>
                    <span>Coupon ({couponResult.code})</span>
                    <span>-{cart.currency} {couponResult.discountAmount.toFixed(2)}</span>
                  </div>
                </div>
              ) : null}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: '#10201B' }}>{t('orderTotalLabel')}</span>
                <strong style={{ fontSize: 26, color: '#0E5A43' }}>
                  {cart.currency}{' '}
                  {(couponResult?.valid ? couponResult.finalAmount : cart.subtotal).toFixed(2)}
                </strong>
              </div>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="submit"
                  className="dk-pill-btn dk-pill-btn-primary"
                  style={{ minHeight: 46, padding: '0 26px', fontSize: 14.5 }}
                  disabled={placing || addresses.length === 0 || cart.hasIssues}
                  title={cart.hasIssues ? t('cartHasIssues') : undefined}
                >
                  {placing
                    ? 'Processing order…'
                    : payWithWaafipay
                      ? `${t('placeOrder')} & Pay`
                      : t('placeOrder')}
                </button>
                <Link
                  href="/cart"
                  className="dk-pill-btn dk-pill-btn-outline"
                  style={{ minHeight: 46, padding: '0 22px', fontSize: 14 }}
                >
                  {t('cartTitle')}
                </Link>
              </div>
            </div>
          </form>
        ) : (
          <EmptyState title={t('cartEmpty')} body={t('cartEmptyBody')} />
        )}
      </section>
    </main>
  );
}
