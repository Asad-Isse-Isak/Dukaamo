import { useCallback, useEffect, useState } from 'react';
import { Link } from 'expo-router';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { SellerBusinessDetailDto } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { MobileLogo, MobileSkeleton, MobileVerifiedBadge } from '../../components/ui';
import { mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileSellerShopScreen() {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [businesses, setBusinesses] = useState<SellerBusinessDetailDto[]>([]);
  const [displayName, setDisplayName] = useState('');
  const [cuisineType, setCuisineType] = useState('Somali Traditional');
  const [region, setRegion] = useState('Banadir');
  const [city, setCity] = useState('Mogadishu');
  const [addressLine, setAddressLine] = useState('');
  const [logoAssetKey, setLogoAssetKey] = useState('');
  const [bannerAssetKey, setBannerAssetKey] = useState('');
  const [mediaConfigured, setMediaConfigured] = useState<boolean | null>(null);
  const [isPublished, setIsPublished] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [list, cfg] = await Promise.all([
        mobileApi.listMyBusinesses(),
        mobileApi.getMediaConfigStatus().catch(() => null),
      ]);
      setMediaConfigured(cfg ? cfg.configured : null);
      setBusinesses(list);
      const first = list[0];
      if (first) {
        const isRest = first.businessType === 'RESTAURANT';
        const profile = isRest ? first.restaurant : first.shop;
        setDisplayName(profile?.displayName ?? first.displayName);
        setCuisineType(first.restaurant?.cuisineType ?? 'Somali Traditional');
        setRegion(profile?.region ?? first.region);
        setCity(profile?.city ?? first.city);
        setAddressLine(profile?.addressLine ?? `${first.city} Central`);
        setLogoAssetKey(profile?.logoAssetKey ?? '');
        setBannerAssetKey(profile?.bannerAssetKey ?? '');
        setIsPublished(profile?.isPublished ?? false);
      }
    } catch {
      setErrorMessage('Sign in as a verified Seller Owner (shops.manage) to manage storefronts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBusinesses();
  }, [loadBusinesses]);

  const active = businesses[0] ?? null;
  const eligible =
    active?.verificationStatus === 'APPROVED' && active?.isPubliclyActive;

  async function handleSave() {
    if (!active) return;
    setNotice(null);
    setErrorMessage(null);
    try {
      if (active.businessType === 'RESTAURANT') {
        await mobileApi.upsertMyRestaurantProfile(active.id, {
          displayName,
          cuisineType,
          region,
          city,
          addressLine,
          ...(logoAssetKey.trim() ? { logoAssetKey: logoAssetKey.trim() } : {}),
          ...(bannerAssetKey.trim() ? { bannerAssetKey: bannerAssetKey.trim() } : {}),
          isPublished,
        });
      } else {
        await mobileApi.upsertMyShopProfile(active.id, {
          displayName,
          region,
          city,
          addressLine,
          ...(logoAssetKey.trim() ? { logoAssetKey: logoAssetKey.trim() } : {}),
          ...(bannerAssetKey.trim() ? { bannerAssetKey: bannerAssetKey.trim() } : {}),
          supportsWholesale: active.businessType === 'WHOLESALER',
          isPublished,
        });
      }
      setNotice('Storefront profile saved.');
      await loadBusinesses();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save storefront');
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.softMint }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <MobileVerifiedBadge label={translate('en', 'verifiedSeller')} />
        </View>

        <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
          {translate('en', 'myShop')}
        </Text>

        {notice ? (
          <View style={{ backgroundColor: theme.surface, borderColor: theme.mintBorder, borderWidth: 1, padding: 12, borderRadius: radii.md }}>
            <Text style={{ color: theme.primary, fontWeight: '700' }}>{notice}</Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 12, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : null}

        {loading ? (
          <MobileSkeleton height={120} />
        ) : !active ? (
          <View style={{ backgroundColor: theme.surface, padding: 16, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, gap: 8 }}>
            <Text style={{ color: theme.primary, fontWeight: '700' }}>No Verified Business Yet</Text>
            <Link href="/seller/onboarding" style={{ color: theme.accent, fontWeight: '700' }}>
              {translate('en', 'sellerOnboarding')} →
            </Link>
          </View>
        ) : (
          <View style={{ backgroundColor: theme.surface, padding: 16, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, gap: 12 }}>
            <Text style={{ color: theme.primary, fontWeight: '700' }}>
              {active.displayName} ({active.businessType} · {active.verificationStatus})
            </Text>

            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              placeholder="Storefront display name"
              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radii.md, padding: 10 }}
            />
            {active.businessType === 'RESTAURANT' ? (
              <TextInput
                value={cuisineType}
                onChangeText={setCuisineType}
                placeholder={translate('en', 'cuisineTypeLabel')}
                style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radii.md, padding: 10 }}
              />
            ) : null}
            <TextInput
              value={city}
              onChangeText={setCity}
              placeholder={translate('en', 'cityLabel')}
              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radii.md, padding: 10 }}
            />
            <TextInput
              value={addressLine}
              onChangeText={setAddressLine}
              placeholder={translate('en', 'streetAddressLabel')}
              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radii.md, padding: 10 }}
            />
            <TextInput
              value={logoAssetKey}
              onChangeText={setLogoAssetKey}
              placeholder={translate('en', 'shopLogoLabel')}
              autoCapitalize="none"
              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radii.md, padding: 10 }}
            />
            <TextInput
              value={bannerAssetKey}
              onChangeText={setBannerAssetKey}
              placeholder={translate('en', 'shopBannerLabel')}
              autoCapitalize="none"
              style={{ borderWidth: 1, borderColor: theme.border, borderRadius: radii.md, padding: 10 }}
            />
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>
              {mediaConfigured === false
                ? 'Cloudinary credentials not set yet — asset key fields accept safe storage keys.'
                : 'Cloudinary signed storefront media ready.'}
            </Text>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.text, fontWeight: '600', flex: 1 }}>
                {translate('en', 'publishStorefront')}
              </Text>
              <Switch value={isPublished} disabled={!eligible} onValueChange={setIsPublished} />
            </View>

            <Pressable
              onPress={() => void handleSave()}
              style={{ backgroundColor: theme.primary, borderRadius: radii.md, padding: 12, alignItems: 'center' }}
            >
              <Text style={{ color: theme.white, fontWeight: '700' }}>Save Storefront</Text>
            </Pressable>
          </View>
        )}

        <Link href="/seller" style={{ color: theme.primary, fontWeight: '700' }}>
          ← {translate('en', 'sellerCenter')}
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}
