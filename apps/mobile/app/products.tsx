import { useCallback, useEffect, useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, SafeAreaView, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import type { BrandDto, CategoryDto, ProductSummaryDto } from '@dukaamo/types';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { useTheme } from '../lib/theme';
import {
  MobileFilterChips,
  MobileLogo,
  MobileProductCard,
  MobileSearch,
  MobileSkeleton,
  MobileSponsoredBadge,
  MobileToast,
  useMobileToast,
} from '../components/ui';
import { extractMobileError, mobileApi } from '../lib/auth-client';

const SORT_OPTIONS = [
  { id: 'newest', label: translate('en', 'newest') },
  { id: 'popular', label: translate('en', 'mostPopular') },
  { id: 'price_asc', label: translate('en', 'priceLowHigh') },
  { id: 'price_desc', label: translate('en', 'priceHighLow') },
  { id: 'rating', label: translate('en', 'topRated') },
];

function formatPrice(value: number | null, currency: string): string {
  if (value === null) return '—';
  return `${currency} ${value.toFixed(2)}`;
}

export default function MobileProductsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cardWidth = Math.floor((width - 40 - 12) / 2);
  const params = useLocalSearchParams<{ category?: string; brand?: string; search?: string }>();
  const toast = useMobileToast();
  const showToast = toast.show;
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [brands, setBrands] = useState<BrandDto[]>([]);
  const [search, setSearch] = useState(params.search ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [category, setCategory] = useState(params.category ?? '');
  const [brand, setBrand] = useState(params.brand ?? '');
  const [channel, setChannel] = useState<'' | 'retail' | 'wholesale'>('');
  const [sortBy, setSortBy] = useState('newest');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(handle);
  }, [search]);

  const loadFacets = useCallback(async () => {
    try {
      const [catsRes, brandsRes] = await Promise.all([
        mobileApi.listCatalogCategories({ limit: 100 }),
        mobileApi.listCatalogBrands({ limit: 100 }),
      ]);
      setCategories(catsRes.items);
      setBrands(brandsRes.items);
    } catch {
      setCategories([]);
      setBrands([]);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await mobileApi.listCatalogProducts({
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
        ...(category ? { category } : {}),
        ...(brand ? { brand } : {}),
        ...(channel ? { channel } : {}),
        sortBy,
        limit: 30,
      });
      setProducts(res.items);
    } catch {
      setErrorMessage('Could not load the product catalog right now.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, category, brand, channel, sortBy]);

  useEffect(() => {
    void loadFacets();
  }, [loadFacets]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  async function addToCart(product: ProductSummaryDto) {
    const useWholesale = !product.supportsRetail && product.supportsWholesale;
    const cartChannel: 'retail' | 'wholesale' = useWholesale ? 'wholesale' : 'retail';
    const quantity = useWholesale ? Math.max(1, product.wholesaleMinQty ?? 1) : 1;
    try {
      await mobileApi.addCartItem({ productId: product.id, channel: cartChannel, quantity });
      showToast(`${product.name} ${translate('en', 'addedToCart')}`, 'success');
    } catch (error) {
      if (error instanceof DukaamoApiError && error.status === 401) {
        router.push('/auth/login');
        return;
      }
      showToast(extractMobileError(error, 'Could not add to cart'), 'error');
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Link href="/search" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
              {translate('en', 'searchResults')}
            </Link>
            <Link href="/categories" style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>
              {translate('en', 'categoryDiscovery')}
            </Link>
          </View>
        </View>

        {toast.message ? <MobileToast message={toast.message} tone={toast.tone} onClose={toast.clear} /> : null}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
            {translate('en', 'browseProducts')}
          </Text>
          {!loading ? (
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600' }}>
              {products.length} {products.length === 1 ? 'product' : 'products'}
            </Text>
          ) : null}
        </View>

        <MobileSearch
          value={search}
          onChangeText={setSearch}
          onSubmit={() => void loadProducts()}
          placeholder={translate('en', 'searchPlaceholder')}
        />

        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
            {translate('en', 'categoryDiscovery')}
          </Text>
          <MobileFilterChips
            options={[{ id: '', label: 'All' }, ...categories.map((c) => ({ id: c.slug, label: c.nameEn }))]}
            selected={category}
            onSelect={setCategory}
          />
        </View>

        {brands.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
              {translate('en', 'brandsLabel')}
            </Text>
            <MobileFilterChips
              options={[{ id: '', label: 'All' }, ...brands.map((b) => ({ id: b.slug, label: b.name }))]}
              selected={brand}
              onSelect={setBrand}
            />
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
            {translate('en', 'availabilityLabel')}
          </Text>
          <MobileFilterChips
            options={[
              { id: '', label: 'All' },
              { id: 'retail', label: translate('en', 'retail') },
              { id: 'wholesale', label: translate('en', 'wholesale') },
            ]}
            selected={channel}
            onSelect={(id) => setChannel(id as '' | 'retail' | 'wholesale')}
          />
        </View>

        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
            {translate('en', 'sortByLabel')}
          </Text>
          <MobileFilterChips options={SORT_OPTIONS} selected={sortBy} onSelect={setSortBy} />
        </View>

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : loading ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {Array.from({ length: 4 }).map((_, index) => (
              <View key={`product-skeleton-${index}`} style={{ width: cardWidth }}>
                <MobileSkeleton height={280} />
              </View>
            ))}
          </View>
        ) : products.length === 0 ? (
          <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>No published products match your filters</Text>
            <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>
              Try clearing filters or searching for another keyword.
            </Text>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {products.map((product) => {
              const useWholesale = !product.supportsRetail && product.supportsWholesale;
              return (
                <View key={product.id} style={{ width: cardWidth, position: 'relative' }}>
                  <MobileProductCard
                    title={product.name}
                    imageUrl={product.primaryImageUrl ?? undefined}
                    price={formatPrice(
                      useWholesale ? product.wholesalePrice : product.retailPrice,
                      product.currency,
                    )}
                    channel={useWholesale ? 'wholesale' : 'retail'}
                    rating={product.ratingCount > 0 ? product.ratingAvg : undefined}
                    reviewCount={product.ratingCount}
                    onPress={() => router.push(`/products/${encodeURIComponent(product.slug)}`)}
                    onAddToCart={() => void addToCart(product)}
                  />
                  {product.sponsored ? (
                    <View style={{ position: 'absolute', top: 20, left: 20 }}>
                      <MobileSponsoredBadge />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <View style={{ flex: 1 }}>
            <Link href="/" asChild>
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
                  {translate('en', 'home')}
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
