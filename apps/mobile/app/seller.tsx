import { useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import type { AccessControlSummary } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { hasPermission, translate } from '@dukaamo/shared';
import { MobileKpiCard, MobileLogo, MobileSkeleton, MobileVerifiedBadge } from '../components/ui';
import { mobileApi } from '../lib/auth-client';
import { useTheme } from '../lib/theme';

export default function SellerScreen() {
  const { theme } = useTheme();
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);

  useEffect(() => {
    mobileApi
      .getMyAccess()
      .then((res) => setAccess(res))
      .catch(() => setAccess(null))
      .finally(() => setLoading(false));
  }, []);

  const allowed = hasPermission(access, 'seller_center.access');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.softMint }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
          <MobileLogo inverted={false} showTagline={false} />
          <MobileVerifiedBadge label={translate('en', 'verifiedSeller')} />
        </View>
        <Text style={{ color: theme.primary, fontSize: 26, fontWeight: '700' }}>
          {translate('en', 'sellerCenter')}
        </Text>
        <Text style={{ color: theme.text, fontSize: 14, lineHeight: 20 }}>
          Seller tools live in this same DUKAAMO mobile app. Access requires an authorized Seller role (`seller_center.access`).
        </Text>

        {loading ? (
          <MobileSkeleton height={90} />
        ) : !access ? (
          <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 10 }}>
            <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 15 }}>
              Sign in as a Seller
            </Text>
            <Link href="/auth/login" style={{ color: theme.accent, fontWeight: '700', fontSize: 14 }}>
              {translate('en', 'signIn')} →
            </Link>
          </View>
        ) : !allowed ? (
          <View style={{ backgroundColor: theme.dangerSurface, borderRadius: radii.lg, padding: 16, gap: 6 }}>
            <Text style={{ color: theme.error, fontWeight: '700', fontSize: 15 }}>
              {translate('en', 'accessDeniedTitle')}
            </Text>
            <Text style={{ color: theme.error, fontSize: 13 }}>
              {translate('en', 'accessDeniedBody')} ({access.roles.join(', ')})
            </Text>
          </View>
        ) : (
          <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.mintBorder, padding: 14 }}>
            <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
              Authorized Role(s): {access.roles.join(', ')}
            </Text>
          </View>
        )}

        <View style={{ gap: 10 }}>
          <MobileKpiCard label="Total Sales" value="—" hint="Live totals arrive with the ledger" />
          <MobileKpiCard label="Total Orders" value="—" hint="No orders yet" />
        </View>
        {[
          { label: translate('en', 'dashboard'), perm: 'seller_center.access' },
          { label: translate('en', 'products'), perm: 'products.read' },
          { label: translate('en', 'orders'), perm: 'orders.read' },
          { label: translate('en', 'earnings'), perm: 'wallet.read' },
        ]
          .filter((item) => !access || hasPermission(access, item.perm))
          .map((item) => (
            <View
              key={item.label}
              style={{ backgroundColor: theme.surface, borderRadius: radii.md, borderWidth: 1, borderColor: theme.border, padding: 16 }}
            >
              <Text style={{ color: theme.primary, fontWeight: '600' }}>{item.label}</Text>
            </View>
          ))}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, flexWrap: 'wrap', gap: 10 }}>
          <Link href="/" style={{ color: theme.primary, fontWeight: '700' }}>
            Back to marketplace
          </Link>
          <Link href="/seller/shop" style={{ color: theme.accent, fontWeight: '700' }}>
            {translate('en', 'myShop')}
          </Link>
          <Link href="/seller/onboarding" style={{ color: theme.accent, fontWeight: '700' }}>
            {translate('en', 'sellerOnboarding')}
          </Link>
          <Link href="/account/security" style={{ color: theme.primary, fontWeight: '600' }}>
            {translate('en', 'accountSecurity')}
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
