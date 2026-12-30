import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { WishlistDto, WishlistItemDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate, type Locale, type MessageKey } from '@dukaamo/shared';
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
import { useTheme } from '../lib/theme';

function formatMoney(value: number | null, currency: string): string {
  if (value === null) return '—';
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileWishlistScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [locale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [wishlist, setWishlist] = useState<WishlistDto | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const toast = useMobileToast();
  const t = (key: MessageKey) => translate(locale, key);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await mobileApi.getWishlist();
      setWishlist(res);
      setSignedIn(true);
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        setSignedIn(false);
        setWishlist(null);
      } else {
        setErrorMessage(extractMobileError(error, 'Could not load your wishlist'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function removeItem(item: WishlistItemDto) {
    setPendingId(item.id);
    try {
      setWishlist(await mobileApi.removeWishlistItem(item.id));
      toast.show(t('removedFromWishlist'), 'success');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not remove the item'));
    } finally {
      setPendingId(null);
    }
  }

  async function moveToCart(item: WishlistItemDto) {
    setPendingId(item.id);
    try {
      await mobileApi.addCartItem({
        productId: item.productId,
        ...(item.variantId ? { variantId: item.variantId } : {}),
      });
      setWishlist(await mobileApi.removeWishlistItem(item.id));
      toast.show(t('addedToCart'), 'success');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not move the item to your cart'));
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
            <Link href="/cart" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
              {t('cartTitle')} →
            </Link>
          </View>

          <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>{t('wishlistTitle')}</Text>
          {wishlist ? (
            <Text style={{ color: theme.textMuted, fontSize: 13 }}>
              {wishlist.itemCount} {t('savedItemsLabel')}
            </Text>
          ) : null}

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
          ) : wishlist && wishlist.items.length > 0 ? (
            wishlist.items.map((item) => (
              <View
                key={item.id}
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 14,
                  gap: 10,
                }}
              >
                <Link href={`/products/${item.productSlug}`} style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                  {item.name}
                </Link>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {t('perSellerLabel')} {item.businessName}
                </Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 15 }}>
                    {formatMoney(item.retailPrice ?? item.wholesalePrice, item.currency)}
                  </Text>
                  {item.inStock ? (
                    <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>{t('inStock')}</Text>
                  ) : (
                    <Text style={{ color: theme.error, fontSize: 12, fontWeight: '700' }}>{t('outOfStock')}</Text>
                  )}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <MobileButton
                      label={t('moveToCart')}
                      tone="primary"
                      icon="cart-outline"
                      disabled={busy || !item.inStock}
                      onPress={() => moveToCart(item)}
                    />
                  </View>
                  <Pressable
                    disabled={busy}
                    onPress={() => removeItem(item)}
                    accessibilityLabel={`${t('removeFromWishlist')} ${item.name}`}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: radii.md,
                      borderWidth: 1,
                      borderColor: theme.border,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="trash-outline" size={18} color={theme.error} />
                  </Pressable>
                </View>
              </View>
            ))
          ) : (
            <MobileEmpty title={t('wishlistEmpty')} body={t('wishlistEmptyBody')} />
          )}
        </ScrollView>

        <View style={{ paddingHorizontal: 16, paddingBottom: 12, paddingTop: 6, backgroundColor: theme.background }}>
          <MobileBottomNav
            items={[
              { label: t('home'), icon: 'home-outline', onPress: () => router.push('/') },
              { label: t('categories'), icon: 'grid-outline', onPress: () => router.push('/categories') },
              { label: t('cart'), icon: 'cart-outline', onPress: () => router.push('/cart') },
              { label: t('wishlistTitle'), icon: 'heart', active: true, badge: wishlist?.itemCount, onPress: () => router.push('/wishlist') },
              { label: t('profile'), icon: 'person-outline', onPress: () => router.push('/account/profile') },
            ]}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
