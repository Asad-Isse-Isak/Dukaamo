import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ImageBackground,
  Pressable,
  SafeAreaView,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { radii } from '@dukaamo/design-tokens';
import { isLocale, translate, type Locale } from '@dukaamo/shared';
import type { CategoryDto, ProductSummaryDto, RestaurantProfileDto, ShopProfileDto } from '@dukaamo/types';
import {
  MobileBottomNav,
  MobileButton,
  MobileCategoryCard,
  MobileLogo,
  MobileProductCard,
  MobileRestaurantCard,
  MobileSearch,
  MobileShopCard,
  MobileSkeleton,
  MobileToast,
  useMobileToast,
  type MobileIconName,
} from '../components/ui';
import { extractMobileError, mobileApi } from '../lib/auth-client';
import { useTheme } from '../lib/theme';

const CATEGORY_ICONS: Record<string, MobileIconName> = {
  'groceries-and-staples': 'basket-outline',
  beverages: 'cafe-outline',
  'household-and-cleaning': 'sparkles-outline',
  'personal-care': 'happy-outline',
  'electronics-and-mobile': 'phone-portrait-outline',
  'building-and-hardware': 'construct-outline',
  'clothing-and-textiles': 'shirt-outline',
};

function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `$${value.toFixed(2)}`;
}

function categoryIcon(slug: string): MobileIconName {
  return CATEGORY_ICONS[slug] ?? 'grid-outline';
}

export default function HomeScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const toast = useMobileToast();
  const showToast = toast.show;
  const [locale, setLocale] = useState<Locale>('en');
  const [query, setQuery] = useState('');
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [shops, setShops] = useState<ShopProfileDto[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantProfileDto[]>([]);
  const [wholesale, setWholesale] = useState<ProductSummaryDto[]>([]);
  const [browse, setBrowse] = useState<ProductSummaryDto[]>([]);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const { width } = useWindowDimensions();
  const CARD_WIDTH = Math.floor((width - 40 - 12) / 2);

  const heroImage =
    restaurants.find((restaurant) => restaurant.bannerUrl)?.bannerUrl ??
    shops.find((shop) => shop.bannerUrl)?.bannerUrl ??
    browse.find((product) => product.primaryImageUrl)?.primaryImageUrl ??
    wholesale.find((product) => product.primaryImageUrl)?.primaryImageUrl ??
    undefined;

  const loadStorefront = useCallback(async () => {
    setLoading(true);
    try {
      const [categoryRes, shopRes, restaurantRes, wholesaleRes, browseRes] = await Promise.all([
        mobileApi.listCatalogCategories({ limit: 100 }),
        mobileApi.listPublicShops({ limit: 6 }),
        mobileApi.listPublicRestaurants({ limit: 6 }),
        mobileApi.listCatalogProducts({ channel: 'wholesale', limit: 6, sortBy: 'popular' }),
        mobileApi.listCatalogProducts({ limit: 10, sortBy: 'popular' }),
      ]);
      setCategories(categoryRes.items.filter((item) => !item.parentId));
      setShops(shopRes.items);
      setRestaurants(restaurantRes.items);
      setWholesale(wholesaleRes.items);
      setBrowse(browseRes.items);
    } catch (error) {
      showToast(extractMobileError(error, 'Failed to load the storefront'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    mobileApi
      .getProfile()
      .then((res) => {
        setIsSignedIn(true);
        if (isLocale(res.preferences.preferredLocale)) {
          setLocale(res.preferences.preferredLocale);
        }
      })
      .catch(() => setIsSignedIn(false));
  }, []);

  useEffect(() => {
    void loadStorefront();
  }, [loadStorefront]);

  async function addToCart(product: ProductSummaryDto) {
    const channel: 'retail' | 'wholesale' =
      product.supportsRetail || !product.supportsWholesale ? 'retail' : 'wholesale';
    const quantity = channel === 'wholesale' ? Math.max(1, product.wholesaleMinQty ?? 1) : 1;
    try {
      await mobileApi.addCartItem({ productId: product.id, channel, quantity });
      showToast(`${product.name} ${t('addedToCart')}`, 'success');
    } catch (error) {
      showToast(extractMobileError(error, 'Could not add to cart'), 'error');
    }
  }

  const renderProductRow = (items: ProductSummaryDto[], channel: 'retail' | 'wholesale') => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {items.map((product) => (
          <View key={product.id} style={{ width: CARD_WIDTH }}>
            <MobileProductCard
              title={product.name}
              imageUrl={product.primaryImageUrl ?? undefined}
              price={formatUsd(channel === 'wholesale' ? product.wholesalePrice : product.retailPrice)}
              channel={channel}
              rating={product.ratingCount > 0 ? product.ratingAvg : undefined}
              reviewCount={product.ratingCount}
              sponsored={product.sponsored}
              locale={locale}
              onPress={() => router.push(`/products/${product.slug}`)}
              onAddToCart={() => void addToCart(product)}
            />
          </View>
        ))}
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <View style={{ flex: 1, justifyContent: 'space-between' }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 8,
            }}
          >
            <MobileLogo inverted={false} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Pressable
                onPress={() => {
                  const next: Locale = locale === 'en' ? 'so' : 'en';
                  setLocale(next);
                  if (isSignedIn) {
                    void mobileApi.updateProfile({ locale: next }).catch(() => undefined);
                  }
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: radii.sm,
                  backgroundColor: theme.softMint,
                  borderWidth: 1,
                  borderColor: theme.mintBorder,
                }}
              >
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
                  {locale.toUpperCase()}
                </Text>
              </Pressable>
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 999,
                  backgroundColor: theme.surface,
                  borderWidth: 1,
                  borderColor: theme.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="notifications-outline" size={20} color={theme.primary} />
              </View>
            </View>
          </View>

          {toast.message ? (
            <MobileToast message={toast.message} tone={toast.tone} onClose={toast.clear} />
          ) : null}

          <MobileSearch
            placeholder={t('searchPlaceholder')}
            value={query}
            onChangeText={setQuery}
            onSubmit={() =>
              router.push({ pathname: '/products', params: query ? { search: query } : {} })
            }
          />

          <View
            style={{
              borderRadius: radii.lg,
              overflow: 'hidden',
              backgroundColor: theme.primary,
            }}
          >
            <ImageBackground
              source={heroImage ? { uri: heroImage } : undefined}
              style={{ padding: 20, gap: 10 }}
            >
              <View
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: 'rgba(6, 78, 59, 0.82)',
                }}
              />
              <Text
                style={{
                  color: theme.accent,
                  fontSize: 12,
                  fontWeight: '700',
                  letterSpacing: 0.4,
                }}
              >
                {t('taglineEn')}
              </Text>
              <Text style={{ color: theme.white, fontSize: 22, fontWeight: '800', lineHeight: 28 }}>
                {locale === 'so' ? t('taglineSo') : 'Suuqaaga, Doorashadaada.'}
              </Text>
              <Text style={{ color: theme.mintBorder, fontSize: 13 }}>{t('heroSubhead')}</Text>
              <View style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                <MobileButton
                  label={t('shopNow')}
                  tone="accent"
                  icon="arrow-forward"
                  onPress={() => router.push('/products')}
                />
              </View>
            </ImageBackground>
          </View>

          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 }}
          >
            <MobileCategoryCard label={t('fastDelivery')} icon="car-outline" />
            <MobileCategoryCard label={t('securePayments')} icon="shield-checkmark-outline" />
            <MobileCategoryCard label={t('support247')} icon="headset-outline" />
            <MobileCategoryCard label={t('trustedSellers')} icon="star-outline" />
          </View>

          <View style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>
                {t('popularCategories')}
              </Text>
              <Link href="/categories" style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>
                {t('viewAll')}
              </Link>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {loading
                  ? Array.from({ length: 4 }).map((_, index) => (
                      <View key={`cat-skeleton-${index}`} style={{ width: 78, gap: 6 }}>
                        <MobileSkeleton height={60} />
                      </View>
                    ))
                  : categories.slice(0, 8).map((category) => (
                      <MobileCategoryCard
                        key={category.id}
                        label={locale === 'so' ? category.nameSo : category.nameEn}
                        icon={categoryIcon(category.slug)}
                        onPress={() =>
                          router.push({ pathname: '/products', params: { category: category.slug } })
                        }
                      />
                    ))}
              </View>
            </ScrollView>
          </View>

          <View style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>
                {t('shops')} & {t('restaurants')}
              </Text>
              <Link href="/shops" style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>
                {t('viewAll')}
              </Link>
            </View>
            {loading ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: CARD_WIDTH }}>
                  <MobileSkeleton height={170} />
                </View>
                <View style={{ width: CARD_WIDTH }}>
                  <MobileSkeleton height={170} />
                </View>
              </View>
            ) : shops.length === 0 && restaurants.length === 0 ? (
              <MobileSkeleton height={120} />
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {shops.map((shop) => (
                    <View key={shop.id} style={{ width: CARD_WIDTH }}>
                      <MobileShopCard
                        name={shop.displayName}
                        logoUrl={shop.logoUrl ?? undefined}
                        category={
                          shop.supportsWholesale && !shop.supportsRetail
                            ? t('wholesale')
                            : shop.supportsRetail && shop.supportsWholesale
                              ? `${t('retail')} & ${t('wholesale')}`
                              : t('retail')
                        }
                        city={shop.city}
                        verifiedLabel={t('verified')}
                        onPress={() => router.push('/shops')}
                      />
                    </View>
                  ))}
                  {restaurants.map((restaurant) => (
                    <View key={restaurant.id} style={{ width: CARD_WIDTH }}>
                      <MobileRestaurantCard
                        name={restaurant.displayName}
                        imageUrl={(restaurant.bannerUrl ?? restaurant.logoUrl) ?? undefined}
                        area={restaurant.city}
                        onPress={() => router.push('/shops')}
                      />
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}
          </View>

          <View style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>
                {t('wholesale')}
              </Text>
              <Link href="/wholesale" style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>
                {t('viewAll')}
              </Link>
            </View>
            {loading ? (
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: CARD_WIDTH }}>
                  <MobileSkeleton height={280} />
                </View>
                <View style={{ width: CARD_WIDTH }}>
                  <MobileSkeleton height={280} />
                </View>
              </View>
            ) : wholesale.length === 0 ? (
              <MobileSkeleton height={280} />
            ) : (
              renderProductRow(wholesale, 'wholesale')
            )}
          </View>

          <View style={{ gap: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>
                {t('browseProducts')}
              </Text>
              <Link href="/products" style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>
                {t('viewAll')}
              </Link>
            </View>
            {loading ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {Array.from({ length: 4 }).map((_, index) => (
                  <View key={`prod-skeleton-${index}`} style={{ width: CARD_WIDTH }}>
                    <MobileSkeleton height={280} />
                  </View>
                ))}
              </View>
            ) : browse.length === 0 ? (
              <MobileSkeleton height={200} />
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {browse.map((product) => (
                  <View key={product.id} style={{ width: CARD_WIDTH }}>
                    <MobileProductCard
                      title={product.name}
                      imageUrl={product.primaryImageUrl ?? undefined}
                      price={formatUsd(
                        product.supportsRetail || !product.supportsWholesale
                          ? product.retailPrice
                          : product.wholesalePrice,
                      )}
                      channel={product.supportsRetail || !product.supportsWholesale ? 'retail' : 'wholesale'}
                      rating={product.ratingCount > 0 ? product.ratingAvg : undefined}
                      reviewCount={product.ratingCount}
                      sponsored={product.sponsored}
                      locale={locale}
                      onPress={() => router.push(`/products/${product.slug}`)}
                      onAddToCart={() => void addToCart(product)}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>

          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 14,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <Link href="/shops" style={{ color: theme.primary, fontWeight: '700', fontSize: 14 }}>
              {t('shops')} & {t('restaurants')}
            </Link>
            <Link href="/wholesale" style={{ color: theme.primary, fontWeight: '700', fontSize: 14 }}>
              {t('wholesale')}
            </Link>
            <Link href="/products" style={{ color: theme.primary, fontWeight: '700', fontSize: 14 }}>
              {t('browseProducts')}
            </Link>
            <Link href="/seller" style={{ color: theme.primary, fontWeight: '700', fontSize: 14 }}>
              {t('sellerCenter')}
            </Link>
            <Link href="/account/profile" style={{ color: theme.accent, fontWeight: '700', fontSize: 14 }}>
              {t('profile')}
            </Link>
            <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700', fontSize: 14 }}>
              {t('signIn')}
            </Link>
            <Link href="/account/security" style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>
              {t('accountSecurity')}
            </Link>
          </View>
        </ScrollView>

        <View
          style={{
            paddingHorizontal: 16,
            paddingBottom: 12,
            paddingTop: 6,
            backgroundColor: theme.background,
          }}
        >
          <MobileBottomNav
            items={[
              { label: t('home'), icon: 'home', active: true, onPress: () => router.push('/') },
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
