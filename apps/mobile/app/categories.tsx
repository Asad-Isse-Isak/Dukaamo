import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { CategoryDto } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { useTheme } from '../lib/theme';
import {
  MobileButton,
  MobileLogo,
  MobileSkeleton,
  MobileVerifiedBadge,
  type MobileIconName,
} from '../components/ui';
import { mobileApi } from '../lib/auth-client';

const CATEGORY_ICONS: Record<string, MobileIconName> = {
  'groceries-and-staples': 'basket-outline',
  beverages: 'cafe-outline',
  'household-and-cleaning': 'sparkles-outline',
  'personal-care': 'happy-outline',
  'electronics-and-mobile': 'phone-portrait-outline',
  'building-and-hardware': 'construct-outline',
  'clothing-and-textiles': 'shirt-outline',
};

function categoryIcon(slug: string): MobileIconName {
  return CATEGORY_ICONS[slug] ?? 'grid-outline';
}

export default function MobileCategoriesScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await mobileApi.listCatalogCategories({ limit: 100 });
      setCategories(res.items);
    } catch {
      setErrorMessage('Could not load catalog categories right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const parents = categories.filter((c) => !c.parentId);
  const childrenOf = (parentId: string) => categories.filter((c) => c.parentId === parentId);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}
        >
          <MobileLogo inverted={false} showTagline={false} />
          <MobileVerifiedBadge label={translate('en', 'verifiedSeller')} />
        </View>

        <Text style={{ color: theme.primary, fontSize: 22, fontWeight: '700' }}>
          {translate('en', 'categoryDiscovery')}
        </Text>
        <Text style={{ color: theme.text, fontSize: 13 }}>
          Explore every active DUKAAMO category, then open filtered product results.
        </Text>

        {errorMessage ? (
          <View style={{ backgroundColor: theme.dangerSurface, padding: 14, borderRadius: radii.md }}>
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : loading ? (
          <>
            <MobileSkeleton height={140} />
            <MobileSkeleton height={140} />
            <MobileSkeleton height={140} />
          </>
        ) : parents.length === 0 ? (
          <View
            style={{
              backgroundColor: theme.surface,
              padding: 18,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <Text style={{ color: theme.text, fontWeight: '700' }}>No categories yet</Text>
            <Text style={{ color: theme.text, fontSize: 13, marginTop: 4 }}>
              Catalog categories are curated by DUKAAMO administrators.
            </Text>
          </View>
        ) : (
          parents.map((parent) => (
            <View
              key={parent.id}
              style={{
                backgroundColor: theme.surface,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 16,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: radii.md,
                    backgroundColor: theme.softMint,
                    borderWidth: 1,
                    borderColor: theme.mintBorder,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={categoryIcon(parent.slug)} size={22} color={theme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>
                    {parent.nameEn}
                  </Text>
                  {parent.nameSo ? (
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>{parent.nameSo}</Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/products', params: { category: parent.slug } })
                  }
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: radii.pill,
                    backgroundColor: theme.softMint,
                    borderWidth: 1,
                    borderColor: theme.mintBorder,
                  }}
                >
                  <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
                    {translate('en', 'viewAll')}
                  </Text>
                </Pressable>
              </View>

              {childrenOf(parent.id).length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {childrenOf(parent.id).map((child) => (
                    <Link
                      key={child.id}
                      href={`/products?category=${encodeURIComponent(child.slug)}`}
                      style={{
                        backgroundColor: theme.background,
                        color: theme.text,
                        fontWeight: '600',
                        fontSize: 12,
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: radii.pill,
                        borderWidth: 1,
                        borderColor: theme.border,
                        overflow: 'hidden',
                      }}
                    >
                      {child.nameEn}
                    </Link>
                  ))}
                </View>
              ) : (
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {parent.description ?? 'Browse products in this category.'}
                </Text>
              )}
            </View>
          ))
        )}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <View style={{ flex: 1 }}>
            <MobileButton label={translate('en', 'home')} tone="secondary" onPress={() => router.push('/')} />
          </View>
          <View style={{ flex: 1 }}>
            <MobileButton
              label={translate('en', 'browseProducts')}
              tone="primary"
              onPress={() => router.push('/products')}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
