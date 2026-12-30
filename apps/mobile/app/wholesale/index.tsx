import { useCallback, useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, TextInput, View } from 'react-native';
import type { SupplierSummaryDto } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import {
  MobileChannelBadge,
  MobileLogo,
  MobileSkeleton,
  MobileVerifiedBadge,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileWholesaleDirectoryScreen() {
  const { theme } = useTheme();
  const [channel, setChannel] = useState<'wholesale' | 'retail'>('wholesale');
  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState<SupplierSummaryDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await mobileApi.listWholesaleSuppliers({
        channel,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(region.trim() ? { region: region.trim() } : {}),
        ...(city.trim() ? { city: city.trim() } : {}),
        limit: 30,
      });
      setSuppliers(res.items);
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not load wholesale suppliers'));
      setSuppliers([]);
    } finally {
      setLoading(false);
    }
  }, [channel, search, region, city]);

  useEffect(() => {
    void loadSuppliers();
  }, [loadSuppliers]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <MobileVerifiedBadge label={translate('en', 'verifiedSupplier')} />
        </View>

        <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
          {translate('en', 'wholesaleMarketplace')}
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>
          {translate('en', 'browseSuppliers')}
        </Text>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(['wholesale', 'retail'] as const).map((nextChannel) => {
            const active = channel === nextChannel;
            return (
              <Pressable
                key={nextChannel}
                onPress={() => setChannel(nextChannel)}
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
                  {translate('en', nextChannel)}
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
            onPress={() => void loadSuppliers()}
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

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={region}
            onChangeText={setRegion}
            placeholder={translate('en', 'regionFilter')}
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
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder={translate('en', 'cityFilter')}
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
        </View>

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : loading ? (
          <MobileSkeleton height={120} />
        ) : suppliers.length === 0 ? (
          <View style={{ backgroundColor: theme.surface, padding: 18, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{translate('en', 'noSuppliersYet')}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4 }}>
              Try a different region, city or search term.
            </Text>
          </View>
        ) : (
          suppliers.map((supplier) => (
            <Link key={supplier.businessId} href={`/wholesale/${supplier.slug}`} asChild>
              <Pressable
                style={{
                  backgroundColor: theme.surface,
                  padding: 16,
                  borderRadius: radii.lg,
                  borderWidth: 1,
                  borderColor: theme.mintBorder,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 16 }}>
                      {supplier.displayName}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <Ionicons name="location-outline" size={13} color={theme.textMuted} />
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {supplier.city}, {supplier.region}
                      </Text>
                    </View>
                  </View>
                  {supplier.isVerified ? <MobileVerifiedBadge label={translate('en', 'verified')} /> : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ionicons name="cube-outline" size={13} color={theme.primary} />
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {supplier.wholesaleProductCount} {translate('en', 'wholesaleProductsCountLabel')}
                    </Text>
                  </View>
                  {supplier.supportsWholesale ? <MobileChannelBadge channel="wholesale" /> : null}
                  {supplier.supportsRetail ? <MobileChannelBadge channel="retail" /> : null}
                </View>
              </Pressable>
            </Link>
          ))
        )}

        <Link href="/" style={{ color: theme.primary, fontWeight: '700', marginTop: 6 }}>
          ← {translate('en', 'home')}
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}
