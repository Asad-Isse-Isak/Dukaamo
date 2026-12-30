import { useCallback, useEffect, useState } from 'react';
import { Link, useLocalSearchParams } from 'expo-router';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type {
  CatalogDiscoveryFacetsDto,
  CatalogSearchSuggestionsDto,
  ProductSummaryDto,
} from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import {
  MobileFilterChips,
  MobileLogo,
  MobileSearch,
  MobileSkeleton,
  MobileSponsoredBadge,
} from '../components/ui';
import { mobileApi } from '../lib/auth-client';
import { useTheme } from '../lib/theme';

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

export default function MobileSearchScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ q?: string; search?: string }>();
  const initialQuery = params.q ?? params.search ?? '';

  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<CatalogSearchSuggestionsDto | null>(null);

  const [facets, setFacets] = useState<CatalogDiscoveryFacetsDto | null>(null);
  const [products, setProducts] = useState<ProductSummaryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [channel, setChannel] = useState<'' | 'retail' | 'wholesale'>('');
  const [inStock, setInStock] = useState(false);
  const [sortBy, setSortBy] = useState('newest');

  // Debounced typeahead suggestions to avoid a request on every keystroke.
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setSuggestions(null);
      return;
    }
    const handle = setTimeout(() => {
      mobileApi
        .getCatalogSearchSuggestions(term, 8)
        .then((res) => setSuggestions(res))
        .catch(() => setSuggestions(null));
    }, 300);
    return () => clearTimeout(handle);
  }, [query]);

  const loadResults = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const filterParams = {
        ...(submittedQuery.trim() ? { search: submittedQuery.trim() } : {}),
        ...(category ? { category } : {}),
        ...(brand ? { brand } : {}),
        ...(channel ? { channel } : {}),
        ...(inStock ? { inStock: true } : {}),
      };
      const [facetRes, productRes] = await Promise.all([
        mobileApi.getDiscoveryFacets(filterParams).catch(() => null),
        mobileApi.listCatalogProducts({ ...filterParams, sortBy, limit: 30 }),
      ]);
      setFacets(facetRes);
      setProducts(productRes.items);
      setTotal(productRes.meta.total);
    } catch {
      setErrorMessage('Could not load search results right now.');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [submittedQuery, category, brand, channel, inStock, sortBy]);

  useEffect(() => {
    void loadResults();
  }, [loadResults]);

  function submitSearch() {
    setSubmittedQuery(query.trim());
    setSuggestions(null);
  }

  const hasSuggestions = Boolean(
    suggestions &&
      (suggestions.products.length > 0 ||
        suggestions.categories.length > 0 ||
        suggestions.brands.length > 0),
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <Link href="/products" style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}>
            {translate('en', 'browseProducts')} →
          </Link>
        </View>

        <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
          {translate('en', 'searchResults')}
        </Text>

        <MobileSearch
          value={query}
          onChangeText={setQuery}
          onSubmit={submitSearch}
          placeholder={translate('en', 'searchAllPlaceholder')}
        />

        {hasSuggestions && suggestions ? (
          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 14,
              gap: 10,
            }}
          >
            <Text style={{ color: theme.primary, fontSize: 12, fontWeight: '700' }}>
              {translate('en', 'suggestionsLabel')}
            </Text>
            {suggestions.products.map((item) => (
              <Link key={item.id} href={`/products/${encodeURIComponent(item.slug)}`} asChild>
                <Pressable>
                  <Text style={{ color: theme.text, fontSize: 14, fontWeight: '600' }}>{item.name}</Text>
                </Pressable>
              </Link>
            ))}
            {suggestions.categories.map((item) => (
              <Pressable key={item.id} onPress={() => setCategory(item.slug)}>
                <Text style={{ color: theme.accent, fontSize: 13 }}>
                  {translate('en', 'categories')}: {item.nameEn}
                </Text>
              </Pressable>
            ))}
            {suggestions.brands.map((item) => (
              <Pressable key={item.id} onPress={() => setBrand(item.slug)}>
                <Text style={{ color: theme.accent, fontSize: 13 }}>
                  {translate('en', 'brandsLabel')}: {item.name}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
            {translate('en', 'categoryDiscovery')}
          </Text>
          <MobileFilterChips
            options={[
              { id: '', label: translate('en', 'allLabel') },
              ...(facets?.categories ?? []).map((c) => ({ id: c.slug, label: `${c.nameEn} (${c.count})` })),
            ]}
            selected={category}
            onSelect={setCategory}
          />
        </View>

        {facets && facets.brands.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
              {translate('en', 'brandsLabel')}
            </Text>
            <MobileFilterChips
              options={[
                { id: '', label: translate('en', 'allLabel') },
                ...facets.brands.map((b) => ({ id: b.slug, label: `${b.name} (${b.count})` })),
              ]}
              selected={brand}
              onSelect={setBrand}
            />
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
            {translate('en', 'channelFilterLabel')}
          </Text>
          <MobileFilterChips
            options={[
              { id: '', label: translate('en', 'allLabel') },
              { id: 'retail', label: translate('en', 'retail') },
              { id: 'wholesale', label: translate('en', 'wholesale') },
            ]}
            selected={channel}
            onSelect={(id) => setChannel(id as '' | 'retail' | 'wholesale')}
          />
        </View>

        <MobileFilterChips
          options={[
            { id: 'all', label: translate('en', 'availabilityLabel') },
            { id: 'instock', label: `${translate('en', 'inStock')} (${facets?.availability.inStock ?? 0})` },
          ]}
          selected={inStock ? 'instock' : 'all'}
          onSelect={(id) => setInStock(id === 'instock')}
        />

        <View style={{ gap: 8 }}>
          <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
            {translate('en', 'sortByLabel')}
          </Text>
          <MobileFilterChips options={SORT_OPTIONS} selected={sortBy} onSelect={setSortBy} />
        </View>

        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
          {total} {translate('en', 'resultsCountLabel')}
        </Text>

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : loading ? (
          <MobileSkeleton height={180} />
        ) : products.length === 0 ? (
          <View
            style={{
              backgroundColor: theme.surface,
              padding: 18,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <Text style={{ color: theme.text, fontWeight: '700' }}>
              {translate('en', 'noSuggestions')}
            </Text>
          </View>
        ) : (
          products.map((product) => (
            <Link key={product.id} href={`/products/${encodeURIComponent(product.slug)}`} asChild>
              <Pressable
                style={{
                  backgroundColor: theme.surface,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.border,
                  padding: 12,
                  gap: 8,
                }}
              >
                {product.sponsored ? <MobileSponsoredBadge /> : null}
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>{product.name}</Text>
                {product.shortDescription ? (
                  <Text style={{ color: theme.textMuted, fontSize: 12 }} numberOfLines={2}>
                    {product.shortDescription}
                  </Text>
                ) : null}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 15 }}>
                    {formatPrice(product.retailPrice, product.currency)}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {product.availableQty > 0
                      ? translate('en', 'inStock')
                      : translate('en', 'outOfStock')}
                  </Text>
                </View>
                {product.category ? (
                  <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '600' }}>
                    {product.category.nameEn}
                  </Text>
                ) : null}
              </Pressable>
            </Link>
          ))
        )}

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
          <Link href="/" style={{ color: theme.primary, fontWeight: '700' }}>
            ← {translate('en', 'home')}
          </Link>
          <Link href="/products" style={{ color: theme.accent, fontWeight: '700' }}>
            {translate('en', 'browseProducts')} →
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
