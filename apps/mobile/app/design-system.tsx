import { useState } from 'react';
import { Link } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';
import { isLocale, translate, type Locale } from '@dukaamo/shared';
import {
  MobileBottomNav,
  MobileBreadcrumbs,
  MobileButton,
  MobileConfirmDialog,
  MobileDataTable,
  MobileDateField,
  MobileDialog,
  MobileDrawer,
  MobileEmpty,
  MobileErrorState,
  MobileFilterChips,
  MobileKpiCard,
  MobileLogo,
  MobileMenu,
  MobilePagination,
  MobileProductCard,
  MobileRestaurantCard,
  MobileSearch,
  MobileSelectField,
  MobileShopCard,
  MobileSkeleton,
  MobileTabs,
  MobileTextField,
  MobileToast,
  MobileUploadField,
  useMobileToast,
} from '../components/ui';

export default function MobileDesignSystemScreen() {
  const { theme } = useTheme();
  const [locale, setLocale] = useState<Locale>('en');
  const [city, setCity] = useState('mogadishu');
  const [page, setPage] = useState(1);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const toast = useMobileToast();
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <MobileLogo inverted={false} />
          <MobileButton
            label={locale === 'en' ? 'SO' : 'EN'}
            tone="secondary"
            onPress={() => {
              const next = locale === 'en' ? 'so' : 'en';
              if (isLocale(next)) setLocale(next);
            }}
          />
        </View>
        <MobileBreadcrumbs items={[{ label: t('home') }, { label: 'Design system' }]} />
        <Text style={{ color: theme.textMuted, fontSize: 13 }}>
          Component examples for the Emerald system. Not live products, orders, or balances.
        </Text>

        <MobileSearch placeholder={t('searchPlaceholder')} />
        <MobileTextField label="Business name" placeholder="Dukaamo Shop" helperText="Public shop display name" />
        <MobileTextField label="Phone" error="Enter a valid phone number" value="12" />
        <MobileSelectField
          label="City"
          value={city}
          onChange={setCity}
          options={[
            { value: 'mogadishu', label: 'Mogadishu' },
            { value: 'hargeisa', label: 'Hargeisa' },
          ]}
        />
        <MobileDateField label="Start date" />
        <MobileUploadField label="Shop logo" onPress={() => toast.show('Upload picker ready in Phase 9')} />

        <View style={{ gap: 8 }}>
          <MobileButton label="Primary" tone="primary" onPress={() => setDialogVisible(true)} />
          <MobileButton label={t('shopNow')} tone="accent" icon="cart-outline" onPress={() => toast.show('Saved', 'success')} />
          <MobileButton label="Open Drawer" tone="secondary" onPress={() => setDrawerVisible(true)} />
          <MobileButton label="Confirm Action" tone="danger" onPress={() => setConfirmVisible(true)} />
          <MobileButton label="Disabled" disabled />
        </View>

        <MobileFilterChips
          options={[
            { id: 'all', label: 'All' },
            { id: 'retail', label: t('retail') },
            { id: 'wholesale', label: t('wholesale') },
          ]}
        />
        <MobileTabs
          tabs={[
            { id: 'desc', label: 'Description', content: 'Description panel' },
            { id: 'spec', label: 'Specifications', content: 'Specifications panel' },
          ]}
        />
        <MobileMenu
          label="More actions"
          items={['Edit', 'Pause', 'Archive']}
          onSelect={(item) => toast.show(`Selected: ${item}`)}
        />
        <MobileProductCard
          title="Example product card"
          price="$299.00"
          compareAt="$375.00"
          discountPercent={20}
          channel="retail"
          rating={4.8}
          reviewCount={1200}
          sponsored
          locale={locale}
          onAddToCart={() => toast.show('Added example item', 'success')}
        />
        <MobileShopCard
          name="Example shop"
          category="Electronics"
          city="Mogadishu"
          rating={4.9}
          verifiedLabel={t('verifiedSeller')}
        />
        <MobileRestaurantCard name="Example restaurant" area="Hodan, Mogadishu" rating={4.7} />
        <MobileKpiCard label="Example KPI" value="—" hint="Placeholder, not a balance" />
        <MobileDataTable columns={['Item', 'Status']} rows={[['Example row', 'Draft']]} />
        <MobilePagination page={page} pages={3} onPage={setPage} />
        <MobileSkeleton height={40} />
        <MobileEmpty title={t('emptyTitle')} body={t('emptyBody')} />
        <MobileErrorState
          title={t('errorTitle')}
          body={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => toast.show('Retry triggered', 'error')}
        />
        {toast.message ? <MobileToast message={toast.message} tone={toast.tone} onClose={toast.clear} /> : null}

        <MobileBottomNav
          items={[
            { label: t('home'), icon: 'home', active: true },
            { label: t('categories'), icon: 'grid-outline' },
            { label: t('cart'), icon: 'cart-outline', badge: 2 },
            { label: t('orders'), icon: 'receipt-outline' },
            { label: t('profile'), icon: 'person-outline' },
          ]}
        />

        <MobileDialog
          visible={dialogVisible}
          title="Design System Dialog"
          body="Example modal using Emerald tokens."
          confirmLabel={t('close')}
          onClose={() => setDialogVisible(false)}
        />
        <MobileConfirmDialog
          visible={confirmVisible}
          title={t('confirm')}
          body="This only demonstrates the mobile confirmation dialog."
          confirmLabel={t('confirm')}
          cancelLabel={t('cancel')}
          onConfirm={() => toast.show('Confirmed', 'success')}
          onCancel={() => setConfirmVisible(false)}
        />
        <MobileDrawer visible={drawerVisible} title="Filters" onClose={() => setDrawerVisible(false)}>
          <Text style={{ color: theme.textMuted }}>Example mobile bottom-sheet drawer.</Text>
        </MobileDrawer>

        <Link href="/" style={{ color: theme.primary, fontWeight: '700', marginBottom: 16 }}>
          ← Back
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}
