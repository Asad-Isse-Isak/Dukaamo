import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { OrderSummaryDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate, type Locale, type MessageKey } from '@dukaamo/shared';
import {
  MobileBottomNav,
  MobileEmpty,
  MobileLogo,
  MobileSkeleton,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { ORDER_STATUS_KEY } from '../../lib/order-status';
import { useTheme } from '../../lib/theme';

function formatMoney(value: number, currency: string): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileOrdersScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [locale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [orders, setOrders] = useState<OrderSummaryDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const t = (key: MessageKey) => translate(locale, key);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await mobileApi.listMyOrders({ limit: 50 });
      setOrders(res.items);
      setSignedIn(true);
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        setSignedIn(false);
        setOrders([]);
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            <MobileLogo inverted={false} showTagline={false} />
            <Link href="/cart" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
              {t('cartTitle')} →
            </Link>
          </View>

          <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>{t('ordersTitle')}</Text>

          {errorMessage ? (
            <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
              <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
            </View>
          ) : null}

          {loading ? (
            <MobileSkeleton height={110} />
          ) : !signedIn ? (
            <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{t('signInToAddCart')}</Text>
              <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700' }}>
                {t('signIn')} →
              </Link>
            </View>
          ) : orders.length > 0 ? (
            orders.map((order) => (
              <Pressable
                key={order.id}
                onPress={() => router.push(`/orders/${order.id}`)}
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 14,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ color: theme.text, fontWeight: '800', fontSize: 14 }}>
                    {t('orderNumberLabel')} {order.orderNumber}
                  </Text>
                  <View style={{ backgroundColor: theme.softMint, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
                      {t(ORDER_STATUS_KEY[order.status])}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {order.businessName} · {order.itemCount} {t('orderItemsLabel')}
                  </Text>
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 14 }}>
                    {formatMoney(order.totalAmount, order.currency)}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {t('orderPlacedOn')} {new Date(order.placedAt).toLocaleDateString()}
                </Text>
              </Pressable>
            ))
          ) : (
            <MobileEmpty title={t('ordersEmpty')} body={t('ordersEmptyBody')} />
          )}
        </ScrollView>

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
