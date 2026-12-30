import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView, ScrollView, Switch, Text, View } from 'react-native';
import type { AddressDto, CartDto, PublicPaymentConfigDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate, type Locale, type MessageKey } from '@dukaamo/shared';
import {
  MobileButton,
  MobileEmpty,
  MobileLogo,
  MobileSelectField,
  MobileSkeleton,
  MobileTextField,
} from '../components/ui';
import { extractMobileError, mobileApi } from '../lib/auth-client';
import { useTheme } from '../lib/theme';

function formatMoney(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

function addressLabel(address: AddressDto): string {
  return `${address.label} · ${address.city}, ${address.region}`;
}

export default function MobileCheckoutScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [locale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [cart, setCart] = useState<CartDto | null>(null);
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [note, setNote] = useState('');
  const [payWithWaafipay, setPayWithWaafipay] = useState(true);
  const [payerNumber, setPayerNumber] = useState('');
  const [paymentConfig, setPaymentConfig] = useState<PublicPaymentConfigDto | null>(null);
  const [placing, setPlacing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: MessageKey) => translate(locale, key);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [cartRes, addressList, configRes] = await Promise.all([
        mobileApi.getCart(),
        mobileApi.listAddresses(),
        mobileApi.getPublicPaymentConfig().catch(() => null),
      ]);
      setCart(cartRes);
      setAddresses(addressList);
      setPaymentConfig(configRes);
      const def = addressList.find((a) => a.isDefault) ?? addressList[0];
      setSelectedAddressId((prev) => prev || (def?.id ?? ''));
      if (def?.phone) {
        setPayerNumber((prev) => prev || def.phone);
      }
      setSignedIn(true);
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        setSignedIn(false);
        setCart(null);
      } else {
        setErrorMessage(extractMobileError(error, t('ordersLoadError')));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function placeOrder() {
    setPlacing(true);
    setErrorMessage(null);
    try {
      const result = await mobileApi.checkoutCart({
        ...(selectedAddressId ? { deliveryAddressId: selectedAddressId } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      if (payWithWaafipay && result.orders.length > 0) {
        await Promise.allSettled(
          result.orders.map((order) =>
            mobileApi.initiateOrderPayment(order.id, {
              provider: 'WAAFIPAY',
              ...(payerNumber.trim() ? { payerNumber: payerNumber.trim() } : {}),
            }),
          ),
        );
      }
      const firstOrderId = result.orders[0]?.id;
      router.replace(firstOrderId ? `/orders/${firstOrderId}` : '/orders');
    } catch (error) {
      setErrorMessage(extractMobileError(error, t('ordersLoadError')));
    } finally {
      setPlacing(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <Link href="/cart" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
            {t('cartTitle')} →
          </Link>
        </View>

        <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>{t('checkoutTitle')}</Text>

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : null}

        {loading ? (
          <MobileSkeleton height={140} />
        ) : !signedIn ? (
          <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{t('signInToAddCart')}</Text>
            <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700' }}>
              {t('signIn')} →
            </Link>
          </View>
        ) : cart && cart.groups.length > 0 ? (
          <>
            <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderDeliveryLabel')}</Text>
              {addresses.length === 0 ? (
                <View style={{ gap: 10 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>{t('checkoutNoAddress')}</Text>
                  <Link href="/account/profile" style={{ color: theme.accent, fontWeight: '700' }}>
                    {t('addNewAddress')} →
                  </Link>
                </View>
              ) : (
                <MobileSelectField
                  label={t('orderDeliveryLabel')}
                  options={addresses.map((address) => ({ value: address.id, label: addressLabel(address) }))}
                  value={selectedAddressId}
                  onChange={setSelectedAddressId}
                />
              )}
            </View>

            <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderItemsLabel')}</Text>
              {cart.groups.map((group) => (
                <View key={group.businessId} style={{ gap: 6 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {t('perSellerLabel')} {group.businessName}
                  </Text>
                  {group.items.map((item) => (
                    <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: theme.text, fontSize: 13, flex: 1 }}>
                        {item.name} × {item.quantity}
                      </Text>
                      <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
                        {formatMoney(item.subtotal, cart.currency)}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>

            <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                  {t('paymentMethodLabel')} · {t('paymentProviderWaafipay')}
                </Text>
                {paymentConfig?.waafipay.mode === 'sandbox' ? (
                  <View style={{ backgroundColor: '#FEF3C7', borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ color: '#92400E', fontSize: 11, fontWeight: '700' }}>Sandbox</Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.textMuted, fontSize: 12, flex: 1 }}>
                  Pay now with WaafiPay (Escrow protected)
                </Text>
                <Switch
                  value={payWithWaafipay}
                  onValueChange={setPayWithWaafipay}
                  trackColor={{ true: theme.primary }}
                />
              </View>
              {payWithWaafipay ? (
                <MobileTextField
                  label="WaafiPay Wallet Number"
                  value={payerNumber}
                  onChangeText={setPayerNumber}
                  placeholder="+252 6X XXX XXXX"
                  keyboardType="phone-pad"
                />
              ) : null}
              {paymentConfig?.waafipay.sandboxSimulationEnabled && payWithWaafipay ? (
                <Text style={{ color: '#92400E', fontSize: 11 }}>
                  Sandbox Mode: You can simulate Approve / Decline on the next Order Details screen.
                </Text>
              ) : null}
            </View>

            <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
              <MobileTextField
                label={t('checkoutNoteLabel')}
                value={note}
                onChangeText={setNote}
                placeholder={t('checkoutNoteLabel')}
              />
            </View>

            <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('orderTotalLabel')}</Text>
                <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 20 }}>
                  {formatMoney(cart.subtotal, cart.currency)}
                </Text>
              </View>
              <MobileButton
                label={placing ? 'Processing...' : payWithWaafipay ? `${t('placeOrder')} & Pay` : t('placeOrder')}
                tone="primary"
                icon="card-outline"
                disabled={placing || addresses.length === 0 || cart.hasIssues}
                onPress={placeOrder}
              />
              <Link href="/cart" style={{ color: theme.primary, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>
                {t('cartTitle')}
              </Link>
            </View>
          </>
        ) : (
          <MobileEmpty title={t('cartEmpty')} body={t('cartEmptyBody')} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
