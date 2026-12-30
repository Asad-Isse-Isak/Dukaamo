import { useCallback, useEffect, useState } from 'react';
import { Link } from 'expo-router';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { RestaurantProfileDto, ShopProfileDto } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { MobileLogo, MobileSkeleton, MobileVerifiedBadge } from '../../components/ui';
import { mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileShopsDirectoryScreen() {
  const { theme } = useTheme();
  const [tab, setTab] = useState<'shops' | 'restaurants'>('shops');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [shops, setShops] = useState<ShopProfileDto[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantProfileDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [sRes, rRes] = await Promise.all([
        mobileApi.listPublicShops({
          ...(search.trim() ? { search: search.trim() } : {}),
          limit: 20,
        }),
        mobileApi.listPublicRestaurants({
          ...(search.trim() ? { search: search.trim() } : {}),
          limit: 20,
        }),
      ]);
      setShops(sRes.items);
      setRestaurants(rRes.items);
    } catch {
      setErrorMessage('Could not load verified directory right now.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <MobileVerifiedBadge label={translate('en', 'verifiedSeller')} />
        </View>

        <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
          {tab === 'shops' ? translate('en', 'publicShopsTitle') : translate('en', 'publicRestaurantsTitle')}
        </Text>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(['shops', 'restaurants'] as const).map((nextTab) => {
            const active = tab === nextTab;
            return (
              <Pressable
                key={nextTab}
                onPress={() => setTab(nextTab)}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: radii.md,
                  alignItems: 'center',
                  backgroundColor: active ? theme.primary : theme.surface,
                  borderWidth: 1,
                  borderColor: active ? theme.primary : theme.border,
                }}
              >
                <Text style={{ color: active ? theme.white : theme.text, fontWeight: '700' }}>
                  {nextTab === 'shops' ? translate('en', 'shops') : translate('en', 'restaurants')}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={translate('en', 'searchPlaceholder')}
            style={{
              flex: 1,
              backgroundColor: theme.surface,
              borderRadius: radii.md,
              borderWidth: 1,
              borderColor: theme.border,
              paddingHorizontal: 12,
              paddingVertical: 10,
              color: theme.text,
            }}
          />
          <Pressable
            onPress={() => void loadDirectory()}
            style={{
              backgroundColor: theme.accent,
              borderRadius: radii.md,
              paddingHorizontal: 14,
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: theme.white, fontWeight: '700' }}>{translate('en', 'search')}</Text>
          </Pressable>
        </View>

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : loading ? (
          <MobileSkeleton height={110} />
        ) : tab === 'shops' ? (
          shops.length === 0 ? (
            <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border }}>
              <Text style={{ color: theme.text, fontWeight: '700' }}>No verified shops published yet</Text>
              <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>
                Approved businesses can publish their storefront from Seller Center.
              </Text>
            </View>
          ) : (
            shops.map((shop) => (
              <View
                key={shop.id}
                style={{
                  backgroundColor: theme.surface,
                  padding: 16,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.mintBorder,
                  gap: 4,
                }}
              >
                <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 16 }}>
                  {shop.displayName}
                </Text>
                <Text style={{ color: theme.text, fontSize: 13 }}>
                  {shop.city}, {shop.region} · {shop.supportsWholesale ? 'Retail & Wholesale' : 'Retail'}
                </Text>
                {shop.tagline ? (
                  <Text style={{ color: theme.text, fontSize: 12 }}>{shop.tagline}</Text>
                ) : null}
              </View>
            ))
          )
        ) : restaurants.length === 0 ? (
          <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>No verified restaurants published yet</Text>
          </View>
        ) : (
          restaurants.map((rest) => (
            <View
              key={rest.id}
              style={{
                backgroundColor: theme.surface,
                padding: 16,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: theme.mintBorder,
                gap: 4,
              }}
            >
              <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 16 }}>
                {rest.displayName}
              </Text>
              <Text style={{ color: theme.text, fontSize: 13 }}>
                {rest.cuisineType} · {rest.city} · ~{rest.prepTimeMinutes} min · Min ${rest.minOrderUsd}
              </Text>
            </View>
          ))
        )}

        <Link href="/" style={{ color: theme.primary, fontWeight: '700', marginTop: 6 }}>
          ← {translate('en', 'home')}
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}
