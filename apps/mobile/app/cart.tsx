import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { CartDto, CartItemDto, CartItemIssue } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate, type Locale, type MessageKey } from '@dukaamo/shared';
import { useTheme } from '../lib/theme';
import {
  MobileBottomNav,
  MobileButton,
  MobileEmpty,
  MobileLogo,
  MobileSkeleton,
  MobileToast,
  useMobileToast,
} from '../components/ui';
import { extractMobileError, mobileApi } from '../lib/auth-client';

const ISSUE_LABEL_KEYS: Record<CartItemIssue, MessageKey> = {
  PRODUCT_UNAVAILABLE: 'itemUnavailable',
  CHANNEL_NOT_SUPPORTED: 'issueChannelNotSupported',
  MOQ_NOT_MET: 'issueMoqNotMet',
  INSUFFICIENT_STOCK: 'issueInsufficientStock',
  PRICE_NOT_AVAILABLE: 'issuePriceNotAvailable',
};

function formatMoney(value: number, currency = 'USD'): string {
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileCartScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [locale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [cart, setCart] = useState<CartDto | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const toast = useMobileToast();
  const t = (key: MessageKey) => translate(locale, key);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await mobileApi.getCart();
      setCart(res);
      setSignedIn(true);
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        setSignedIn(false);
        setCart(null);
      } else {
        setErrorMessage(extractMobileError(error, 'Could not load your cart'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateQuantity(item: CartItemDto, quantity: number) {
    if (quantity < 1) return;
    setPendingId(item.id);
    try {
      setCart(await mobileApi.updateCartItem(item.id, { quantity }));
      toast.show(t('cartUpdated'), 'success');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not update the item quantity'));
    } finally {
      setPendingId(null);
    }
  }

  async function removeItem(item: CartItemDto) {
    setPendingId(item.id);
    try {
      setCart(await mobileApi.removeCartItem(item.id));
      toast.show(t('removedFromCart'), 'success');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not remove the item'));
    } finally {
      setPendingId(null);
    }
  }

  async function clearCart() {
    setPendingId('all');
    try {
      setCart(await mobileApi.clearCart());
      toast.show(t('removedFromCart'), 'success');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not clear your cart'));
    } finally {
      setPendingId(null);
    }
  }

  const busy = pendingId !== null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            <MobileLogo inverted={false} showTagline={false} />
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <Link href="/orders" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
                {t('ordersTitle')} →
              </Link>
              <Link href="/wishlist" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
                {t('viewWishlist')} →
              </Link>
            </View>
          </View>

          <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>{t('cartTitle')}</Text>

          {toast.message ? <MobileToast message={toast.message} tone={toast.tone} onClose={toast.clear} /> : null}

          {errorMessage ? (
            <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
              <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
            </View>
          ) : null}

          {loading ? (
            <MobileSkeleton height={120} />
          ) : !signedIn ? (
            <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, gap: 10 }}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>{t('signInToAddCart')}</Text>
              <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700' }}>
                {t('signIn')} →
              </Link>
            </View>
          ) : cart && cart.groups.length > 0 ? (
            <>
              {cart.hasIssues ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    backgroundColor: '#FFFBEB',
                    borderWidth: 1,
                    borderColor: '#FCD34D',
                    borderRadius: radii.md,
                    padding: 12,
                  }}
                >
                  <Ionicons name="alert-circle-outline" size={16} color="#B45309" />
                  <Text style={{ color: '#B45309', fontSize: 12, fontWeight: '600', flex: 1 }}>{t('cartHasIssues')}</Text>
                </View>
              ) : null}

              {cart.groups.map((group) => (
                <View
                  key={group.businessId}
                  style={{
                    backgroundColor: theme.surface,
                    borderRadius: radii.lg,
                    borderWidth: 1,
                    borderColor: theme.border,
                    padding: 14,
                    gap: 10,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>{group.businessName}</Text>
                    <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 14 }}>
                      {formatMoney(group.subtotal, cart.currency)}
                    </Text>
                  </View>

                  {group.items.map((item) => (
                    <View
                      key={item.id}
                      style={{
                        borderTopWidth: 1,
                        borderColor: theme.border,
                        paddingTop: 10,
                        gap: 8,
                      }}
                    >
                      <Link href={`/products/${item.productSlug}`} style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>
                        {item.name}
                      </Link>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <View style={{ backgroundColor: theme.softMint, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 3 }}>
                          <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
                            {t(item.channel === 'wholesale' ? 'wholesale' : 'retail')}
                          </Text>
                        </View>
                        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                          {formatMoney(item.unitPrice, cart.currency)}
                        </Text>
                        {item.bulkDiscountPercent > 0 ? (
                          <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>
                            -{item.bulkDiscountPercent}%
                          </Text>
                        ) : null}
                      </View>
                      {item.issue ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                          <Ionicons name="alert-circle-outline" size={12} color="#B45309" />
                          <Text style={{ color: '#B45309', fontSize: 12, fontWeight: '600' }}>
                            {t(ISSUE_LABEL_KEYS[item.issue])}
                          </Text>
                        </View>
                      ) : null}

                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Pressable
                            disabled={busy || item.quantity <= 1}
                            onPress={() => updateQuantity(item, item.quantity - 1)}
                            accessibilityLabel={`${t('updateQuantity')} ${item.name}`}
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: radii.sm,
                              borderWidth: 1,
                              borderColor: theme.border,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons name="remove" size={16} color={theme.primary} />
                          </Pressable>
                          <Text style={{ minWidth: 28, textAlign: 'center', fontWeight: '700', color: theme.text }}>
                            {item.quantity}
                          </Text>
                          <Pressable
                            disabled={busy}
                            onPress={() => updateQuantity(item, item.quantity + 1)}
                            accessibilityLabel={`${t('updateQuantity')} ${item.name}`}
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: radii.sm,
                              borderWidth: 1,
                              borderColor: theme.border,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons name="add" size={16} color={theme.primary} />
                          </Pressable>
                        </View>
                        <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 14 }}>
                          {formatMoney(item.subtotal, cart.currency)}
                        </Text>
                        <Pressable
                          disabled={busy}
                          onPress={() => removeItem(item)}
                          accessibilityLabel={`${t('removeItem')} ${item.name}`}
                        >
                          <Ionicons name="trash-outline" size={18} color={theme.error} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
              ))}

              <View
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 16,
                  gap: 12,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{t('cartTotalLabel')}</Text>
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 20 }}>
                    {formatMoney(cart.subtotal, cart.currency)}
                  </Text>
                </View>
                <MobileButton
                  label={t('checkoutLabel')}
                  tone="primary"
                  disabled={cart.hasIssues}
                  onPress={() => router.push('/checkout')}
                />
                <MobileButton
                  label={t('clearCart')}
                  tone="secondary"
                  icon="trash-outline"
                  disabled={busy}
                  onPress={clearCart}
                />
                <Link href="/products" style={{ color: theme.primary, fontWeight: '700', fontSize: 13, textAlign: 'center' }}>
                  {t('continueShopping')}
                </Link>
              </View>
            </>
          ) : (
            <MobileEmpty title={t('cartEmpty')} body={t('cartEmptyBody')} />
          )}
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingBottom: 12, paddingTop: 6, backgroundColor: theme.background }}>
          <MobileBottomNav
            items={[
              { label: t('home'), icon: 'home-outline', onPress: () => router.push('/') },
              { label: t('categories'), icon: 'grid-outline', onPress: () => router.push('/categories') },
              { label: t('cart'), icon: 'cart', active: true, badge: cart?.totalItemCount, onPress: () => router.push('/cart') },
              { label: t('wishlistTitle'), icon: 'heart-outline', onPress: () => router.push('/wishlist') },
              { label: t('profile'), icon: 'person-outline', onPress: () => router.push('/account/profile') },
            ]}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
