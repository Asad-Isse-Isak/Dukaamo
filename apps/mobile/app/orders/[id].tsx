import { useCallback, useEffect, useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { OrderDto, PaymentDto, PublicPaymentConfigDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate, type Locale, type MessageKey } from '@dukaamo/shared';
import {
  MobileBottomNav,
  MobileButton,
  MobileConfirmDialog,
  MobileEmpty,
  MobileLogo,
  MobileSkeleton,
  MobileTextField,
  MobileToast,
  useMobileToast,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { ORDER_STATUS_KEY } from '../../lib/order-status';
import { ESCROW_STATUS_KEY, PAYMENT_STATUS_KEY } from '../../lib/payment-status';
import { useTheme } from '../../lib/theme';

function formatMoney(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileOrderDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const orderId = typeof params?.id === 'string' ? params.id : '';
  const [locale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PublicPaymentConfigDto | null>(null);
  const [payerNumber, setPayerNumber] = useState('');
  const [paying, setPaying] = useState(false);
  const [sandboxBusy, setSandboxBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const toast = useMobileToast();
  const t = (key: MessageKey) => translate(locale, key);

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [orderRes, cfgRes] = await Promise.all([
        mobileApi.getMyOrder(orderId),
        mobileApi.getPublicPaymentConfig().catch(() => null),
      ]);
      setOrder(orderRes);
      if (cfgRes) setPaymentConfig(cfgRes);
      setSignedIn(true);
      try {
        setPayment(await mobileApi.getOrderPayment(orderId));
      } catch (paymentError) {
        // A missing payment is expected before the buyer initiates one.
        if (paymentError instanceof DukaamoApiError && paymentError.status === 404) {
          setPayment(null);
        } else {
          throw paymentError;
        }
      }
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        setSignedIn(false);
        setOrder(null);
      } else {
        setErrorMessage(extractMobileError(error, t('ordersLoadError')));
      }
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancelOrder() {
    setPending(true);
    try {
      setOrder(await mobileApi.cancelMyOrder(orderId, {}));
      toast.show(t('cancelOrderSuccess'), 'success');
    } catch (error) {
      setErrorMessage(extractMobileError(error, t('ordersLoadError')));
    } finally {
      setPending(false);
    }
  }

  async function confirmDelivery() {
    setPending(true);
    try {
      setOrder(await mobileApi.confirmOrderDelivery(orderId));
      toast.show(t('orderStatusUpdated'), 'success');
    } catch (error) {
      setErrorMessage(extractMobileError(error, t('ordersLoadError')));
    } finally {
      setPending(false);
    }
  }

  const canCancel = order
    ? order.allowedTransitions.includes('CANCELLED') ||
      order.allowedTransitions.includes('CANCELLATION_REQUESTED')
    : false;
  const canConfirm = order ? order.status === 'SHIPPED' || order.status === 'DELIVERED' : false;
  const paymentSettled = payment?.status === 'SUCCEEDED';
  const canPay = order
    ? !paymentSettled &&
      (order.status === 'PENDING_PAYMENT' || order.status === 'PAYMENT_PROCESSING')
    : false;
  const canSandboxConfirm = Boolean(
    payment &&
      payment.status === 'PENDING' &&
      paymentConfig?.waafipay.mode === 'sandbox' &&
      paymentConfig?.waafipay.sandboxSimulationEnabled,
  );

  async function confirmSandbox(outcome: 'SUCCEEDED' | 'FAILED' | 'CANCELLED') {
    setSandboxBusy(true);
    setErrorMessage(null);
    try {
      const result = await mobileApi.sandboxConfirmOrderPayment(orderId, { outcome });
      setPayment(result);
      toast.show(
        outcome === 'SUCCEEDED'
          ? 'Sandbox payment approved! Order marked PAID.'
          : outcome === 'FAILED'
            ? 'Sandbox payment declined.'
            : 'Sandbox payment cancelled.',
        outcome === 'SUCCEEDED' ? 'success' : 'error',
      );
      await load();
    } catch (error) {
      setErrorMessage(extractMobileError(error, t('paymentInitiateError')));
    } finally {
      setSandboxBusy(false);
    }
  }

  async function payNow() {
    setPaying(true);
    try {
      const result = await mobileApi.initiateOrderPayment(orderId, {
        provider: 'WAAFIPAY',
        ...(payerNumber.trim() ? { payerNumber: payerNumber.trim() } : {}),
      });
      setPayment(result);
      toast.show(
        result.status === 'SUCCEEDED' ? t('paymentInitiated') : t('paymentPendingNotice'),
        'success',
      );
      await load();
    } catch (error) {
      setErrorMessage(extractMobileError(error, t('paymentInitiateError')));
    } finally {
      setPaying(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            <MobileLogo inverted={false} showTagline={false} />
            <Link href="/orders" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
              {t('ordersTitle')} →
            </Link>
          </View>

          {toast.message ? <MobileToast message={toast.message} tone={toast.tone} onClose={toast.clear} /> : null}

          {errorMessage ? (
            <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
              <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
            </View>
          ) : null}

          {loading ? (
            <MobileSkeleton height={160} />
          ) : !signedIn ? (
            <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{t('signInToAddCart')}</Text>
              <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700' }}>
                {t('signIn')} →
              </Link>
            </View>
          ) : order ? (
            <>
              <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 16 }}>{t('orderDetailTitle')}</Text>
                  <View style={{ backgroundColor: theme.softMint, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
                      {t(ORDER_STATUS_KEY[order.status])}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {t('orderNumberLabel')} {order.orderNumber}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {t('orderSellerLabel')} {order.businessName} · {t('orderPlacedOn')}{' '}
                  {new Date(order.placedAt).toLocaleString()}
                </Text>

                {canConfirm || canCancel ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    {canConfirm ? (
                      <View style={{ flex: 1 }}>
                        <MobileButton
                          label={t('orderConfirmDelivery')}
                          tone="primary"
                          icon="checkmark-circle-outline"
                          disabled={pending}
                          onPress={confirmDelivery}
                        />
                      </View>
                    ) : null}
                    {canCancel ? (
                      <View style={{ flex: 1 }}>
                        <MobileButton
                          label={t('orderCancelLabel')}
                          tone="secondary"
                          disabled={pending}
                          onPress={() => setConfirmCancel(true)}
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>

              <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('paymentTitle')}</Text>
                    {paymentConfig?.waafipay.mode === 'sandbox' ? (
                      <View style={{ backgroundColor: '#FEF3C7', borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
                        <Text style={{ color: '#92400E', fontSize: 10, fontWeight: '700' }}>Sandbox</Text>
                      </View>
                    ) : null}
                  </View>
                  {payment ? (
                    <View style={{ backgroundColor: theme.softMint, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                      <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
                        {t(PAYMENT_STATUS_KEY[payment.status])}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {payment ? (
                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>{t('paymentAmountLabel')}</Text>
                      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
                        {formatMoney(payment.amount, payment.currency)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>{t('paymentProviderLabel')}</Text>
                      <Text style={{ color: theme.text, fontSize: 12 }}>{t('paymentProviderWaafipay')}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>{t('escrowStatusLabel')}</Text>
                      <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>
                        {t(ESCROW_STATUS_KEY[payment.escrowStatus])}
                      </Text>
                    </View>
                    {payment.escrowStatus === 'HELD' ? (
                      <Text style={{ color: theme.textMuted, fontSize: 11 }}>{t('escrowNotice')}</Text>
                    ) : null}
                    {payment.failureReason ? (
                      <Text style={{ color: theme.error, fontSize: 12 }}>{payment.failureReason}</Text>
                    ) : null}
                  </View>
                ) : (
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>{t('paymentNone')}</Text>
                )}

                {canSandboxConfirm ? (
                  <View style={{ backgroundColor: '#FFFBEB', borderRadius: radii.md, borderWidth: 1, borderColor: '#FDE68A', padding: 12, gap: 8 }}>
                    <Text style={{ color: '#92400E', fontWeight: '700', fontSize: 13 }}>
                      WaafiPay Sandbox — Test Confirmation
                    </Text>
                    <Text style={{ color: '#78350F', fontSize: 12 }}>
                      Simulate the mobile-money prompt to test Order → Payment → Escrow → Ledger.
                    </Text>
                    <MobileButton
                      label={sandboxBusy ? 'Processing...' : 'Approve Payment (Sandbox)'}
                      tone="primary"
                      icon="checkmark-circle-outline"
                      disabled={sandboxBusy}
                      onPress={() => void confirmSandbox('SUCCEEDED')}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <MobileButton
                          label="Decline"
                          tone="secondary"
                          disabled={sandboxBusy}
                          onPress={() => void confirmSandbox('FAILED')}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <MobileButton
                          label="Cancel"
                          tone="secondary"
                          disabled={sandboxBusy}
                          onPress={() => void confirmSandbox('CANCELLED')}
                        />
                      </View>
                    </View>
                  </View>
                ) : null}

                {canPay ? (
                  <View style={{ gap: 10, borderTopWidth: 1, borderColor: theme.border, paddingTop: 10 }}>
                    <MobileTextField
                      label={`${t('paymentMethodLabel')} · ${t('paymentProviderWaafipay')}`}
                      value={payerNumber}
                      onChangeText={setPayerNumber}
                      placeholder="+252 6X XXX XXXX"
                      keyboardType="phone-pad"
                    />
                    <MobileButton
                      label={paying ? t('paymentWaitProvider') : t('payNow')}
                      tone="primary"
                      icon="card-outline"
                      disabled={paying}
                      onPress={payNow}
                    />
                  </View>
                ) : null}
              </View>

              <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderItemsLabel')}</Text>
                {order.items.map((item) => (
                  <View key={item.id} style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 4 }}>
                    <Link href={`/products/${item.productSlug}`} style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>
                      {item.productName}
                      {item.variantName ? ` · ${item.variantName}` : ''}
                    </Link>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        × {item.quantity} · {formatMoney(item.unitPrice, order.currency)}
                        {item.bulkDiscountPercent > 0 ? ` (-${item.bulkDiscountPercent}%)` : ''}
                      </Text>
                      <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>
                        {formatMoney(item.lineTotal, order.currency)}
                      </Text>
                    </View>
                  </View>
                ))}
                <View style={{ borderTopWidth: 1, borderColor: theme.border, paddingTop: 10, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>{t('orderSubtotalLabel')}</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>{formatMoney(order.subtotal, order.currency)}</Text>
                  </View>
                  {order.discountTotal > 0 ? (
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: '#B45309', fontSize: 12 }}>{t('orderDiscountLabel')}</Text>
                      <Text style={{ color: '#B45309', fontSize: 12 }}>-{formatMoney(order.discountTotal, order.currency)}</Text>
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderTotalLabel')}</Text>
                    <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 20 }}>
                      {formatMoney(order.totalAmount, order.currency)}
                    </Text>
                  </View>
                </View>
              </View>

              {order.deliveryAddress ? (
                <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 6 }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderDeliveryLabel')}</Text>
                  <Text style={{ color: theme.text, fontSize: 13 }}>
                    {order.deliveryAddress.recipientName} · {order.deliveryAddress.phone}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {order.deliveryAddress.streetAddress}
                    {order.deliveryAddress.district ? `, ${order.deliveryAddress.district}` : ''} ·{' '}
                    {order.deliveryAddress.city}, {order.deliveryAddress.region}
                  </Text>
                </View>
              ) : null}

              {order.note ? (
                <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 6 }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderNoteLabel')}</Text>
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>{order.note}</Text>
                </View>
              ) : null}

              <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderTimelineLabel')}</Text>
                {order.events.map((event) => (
                  <View key={event.id} style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: theme.accent, marginTop: 5 }} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                        {t(ORDER_STATUS_KEY[event.toStatus])}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {new Date(event.createdAt).toLocaleString()} · {event.actorRole}
                        {event.note ? ` · ${event.note}` : ''}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <MobileEmpty title={t('ordersEmpty')} body={t('ordersEmptyBody')} />
          )}
        </ScrollView>

        <MobileConfirmDialog
          visible={confirmCancel}
          title={t('orderCancelLabel')}
          body={t('cancellationRequested')}
          confirmLabel={t('confirm')}
          cancelLabel={t('cancel')}
          onConfirm={cancelOrder}
          onCancel={() => setConfirmCancel(false)}
        />

        <View style={{ paddingHorizontal: 16, paddingBottom: 12, paddingTop: 6, backgroundColor: theme.background }}>
          <MobileBottomNav
            items={[
              { label: t('home'), icon: 'home-outline', onPress: () => router.push('/') },
              { label: t('categories'), icon: 'grid-outline', onPress: () => router.push('/categories') },
              { label: t('cart'), icon: 'cart-outline', onPress: () => router.push('/cart') },
              { label: t('wishlistTitle'), icon: 'heart-outline', onPress: () => router.push('/wishlist') },
              { label: t('profile'), icon: 'person-outline', onPress: () => router.push('/account/profile') },
            ]}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
