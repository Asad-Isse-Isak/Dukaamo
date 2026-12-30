import { useCallback, useEffect, useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { ProductDetailDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { useTheme } from '../../lib/theme';
import {
  MobileBreadcrumbs,
  MobileButton,
  MobileEmpty,
  MobileLogo,
  MobileSkeleton,
  MobileToast,
  MobileVerifiedBadge,
  useMobileToast,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';

function formatPrice(value: number | null, currency: string): string {
  if (value === null) return '—';
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileProductDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = params.slug ?? '';
  const [loading, setLoading] = useState(true);
  const [product, setProduct] = useState<ProductDetailDto | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState<'cart' | 'wishlist' | null>(null);
  const toast = useMobileToast();

  const loadProduct = useCallback(async () => {
    if (!slug) {
      setLoading(false);
      setErrorMessage('Missing product reference.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await mobileApi.getCatalogProduct(slug);
      setProduct(res);
    } catch {
      setErrorMessage('This product is not available right now.');
      setProduct(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadProduct();
  }, [loadProduct]);

  async function addToCart() {
    if (!product) return;
    setActionPending('cart');
    try {
      await mobileApi.addCartItem({
        productId: product.id,
        channel: product.supportsRetail ? 'retail' : 'wholesale',
        quantity: product.supportsRetail ? 1 : product.wholesaleMinQty ?? 1,
      });
      toast.show(translate('en', 'addedToCart'), 'success');
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        router.push('/auth/login');
        return;
      }
      toast.show(extractMobileError(error, 'Could not add the item to your cart'), 'error');
    } finally {
      setActionPending(null);
    }
  }

  async function addToWishlist() {
    if (!product) return;
    setActionPending('wishlist');
    try {
      await mobileApi.addWishlistItem({ productId: product.id });
      toast.show(translate('en', 'savedToWishlist'), 'success');
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        router.push('/auth/login');
        return;
      }
      toast.show(extractMobileError(error, 'Could not save the item to your wishlist'), 'error');
    } finally {
      setActionPending(null);
    }
  }

  const availabilityLabel = product
    ? product.availableQty > 0
      ? product.availableQty <= product.lowStockThreshold
        ? translate('en', 'lowStock')
        : translate('en', 'inStock')
      : translate('en', 'outOfStock')
    : '';

  const availabilityTone = !product || product.availableQty > product.lowStockThreshold
    ? { bg: theme.softMint, fg: theme.primary }
    : product.availableQty > 0
      ? { bg: '#FEF3C7', fg: '#B45309' }
      : { bg: theme.dangerSurface, fg: theme.error };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
        </View>

        {toast.message ? <MobileToast message={toast.message} tone={toast.tone} onClose={toast.clear} /> : null}

        {loading ? (
          <MobileSkeleton height={220} />
        ) : errorMessage || !product ? (
          <MobileEmpty
            title="Product unavailable"
            body={errorMessage ?? 'The requested product could not be found.'}
          />
        ) : (
          <>
            <MobileBreadcrumbs
              items={[
                { label: translate('en', 'home') },
                ...(product.category ? [{ label: product.category.nameEn }] : []),
                { label: product.name },
              ]}
            />

            <View
              style={{
                width: '100%',
                height: 260,
                borderRadius: radii.lg,
                overflow: 'hidden',
                backgroundColor: theme.softMint,
                borderWidth: 1,
                borderColor: theme.mintBorder,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {product.primaryImageUrl ? (
                <Image
                  source={{ uri: product.primaryImageUrl }}
                  style={{ width: '100%', height: '100%' }}
                  resizeMode="cover"
                />
              ) : (
                <Ionicons name="image-outline" size={48} color={theme.textMuted} />
              )}
            </View>

            <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
              {product.name}
            </Text>
            {product.shortDescription ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>{product.shortDescription}</Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <View
                style={{
                  backgroundColor: availabilityTone.bg,
                  borderRadius: radii.pill,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <Text style={{ color: availabilityTone.fg, fontSize: 11, fontWeight: '700' }}>
                  {availabilityLabel}
                </Text>
              </View>
              {product.supportsWholesale ? (
                <View
                  style={{
                    backgroundColor: '#D1FAE5',
                    borderRadius: radii.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
                    {translate('en', 'wholesale')}
                  </Text>
                </View>
              ) : null}
            </View>

            <View
              style={{
                backgroundColor: theme.surface,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: theme.mintBorder,
                padding: 16,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>
                  {translate('en', 'retailPriceLabel')}
                </Text>
                <Text
                  style={{
                    color: theme.text,
                    fontSize: 20,
                    fontWeight: '800',
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatPrice(product.retailPrice, product.currency)}
                </Text>
              </View>
              {product.supportsWholesale ? (
                <View style={{ backgroundColor: theme.softMint, borderRadius: radii.md, padding: 12, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: theme.primary, fontSize: 13, fontWeight: '700' }}>
                      {translate('en', 'wholesalePriceLabel')}
                    </Text>
                    <Text
                      style={{
                        color: theme.primary,
                        fontSize: 18,
                        fontWeight: '800',
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {formatPrice(product.wholesalePrice, product.currency)}
                    </Text>
                  </View>
                  {typeof product.wholesaleMinQty === 'number' ? (
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      Minimum order: {product.wholesaleMinQty} units
                    </Text>
                  ) : null}
                </View>
              ) : null}
              {product.sku ? (
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>
                    {translate('en', 'skuLabel')}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
                    {product.sku}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <MobileButton
                  label={product.availableQty > 0 ? translate('en', 'addToCart') : translate('en', 'outOfStock')}
                  tone="primary"
                  icon="cart-outline"
                  disabled={actionPending !== null || product.availableQty <= 0}
                  onPress={addToCart}
                />
              </View>
              <View style={{ flex: 1 }}>
                <MobileButton
                  label={translate('en', 'addToWishlist')}
                  tone="secondary"
                  icon="heart-outline"
                  disabled={actionPending !== null}
                  onPress={addToWishlist}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Link href="/cart" asChild>
                  <Pressable
                    style={{
                      backgroundColor: theme.surface,
                      borderWidth: 1,
                      borderColor: theme.border,
                      borderRadius: radii.pill,
                      paddingVertical: 10,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
                      {translate('en', 'cartTitle')}
                    </Text>
                  </Pressable>
                </Link>
              </View>
              <View style={{ flex: 1 }}>
                <Link href="/wishlist" asChild>
                  <Pressable
                    style={{
                      backgroundColor: theme.surface,
                      borderWidth: 1,
                      borderColor: theme.border,
                      borderRadius: radii.pill,
                      paddingVertical: 10,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>
                      {translate('en', 'viewWishlist')}
                    </Text>
                  </Pressable>
                </Link>
              </View>
            </View>

            {product.business ? (
              <View
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 16,
                  gap: 8,
                }}
              >
                <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
                  {translate('en', 'soldByLabel')}
                </Text>
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 15 }}>
                  {product.business.displayName}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {product.business.city}, {product.business.region}
                </Text>
                {product.business.isPubliclyActive ? (
                  <MobileVerifiedBadge label={translate('en', 'verifiedSeller')} />
                ) : null}
              </View>
            ) : null}

            {product.description ? (
              <View style={{ gap: 6 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                  {translate('en', 'descriptionLabel')}
                </Text>
                <Text style={{ color: theme.text, fontSize: 13 }}>{product.description}</Text>
              </View>
            ) : null}

            {product.attributes.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                  {translate('en', 'specificationsLabel')}
                </Text>
                <View
                  style={{
                    backgroundColor: theme.surface,
                    borderRadius: radii.lg,
                    borderWidth: 1,
                    borderColor: theme.border,
                    padding: 14,
                    gap: 8,
                  }}
                >
                  {product.attributes.map((attr) => (
                    <View
                      key={attr.id}
                      style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Text style={{ color: theme.textMuted, fontSize: 13 }}>{attr.name}</Text>
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>{attr.value}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {product.variants.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>
                  {translate('en', 'variantsLabel')}
                </Text>
                {product.variants.map((variant) => (
                  <View
                    key={variant.id}
                    style={{
                      backgroundColor: theme.surface,
                      borderRadius: radii.md,
                      borderWidth: 1,
                      borderColor: theme.border,
                      padding: 12,
                      gap: 4,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>{variant.name}</Text>
                      <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 14 }}>
                        {formatPrice(variant.retailPrice ?? product.retailPrice, product.currency)}
                      </Text>
                    </View>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {translate('en', 'skuLabel')}: {variant.sku}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {translate('en', 'availabilityLabel')}: {variant.availableQty > 0 ? translate('en', 'inStock') : translate('en', 'outOfStock')}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <View style={{ flex: 1 }}>
            <Link href="/products" asChild>
              <Pressable
                style={{
                  backgroundColor: theme.surface,
                  borderWidth: 1,
                  borderColor: theme.primary,
                  borderRadius: radii.pill,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: theme.primary, fontWeight: '700' }}>
                  {translate('en', 'browseProducts')}
                </Text>
              </Pressable>
            </Link>
          </View>
          <View style={{ flex: 1 }}>
            <Link href="/categories" asChild>
              <Pressable
                style={{
                  backgroundColor: theme.primary,
                  borderRadius: radii.pill,
                  paddingVertical: 12,
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: theme.white, fontWeight: '700' }}>
                  {translate('en', 'categoryDiscovery')}
                </Text>
              </Pressable>
            </Link>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
