import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { DukaamoApiError } from '@dukaamo/api-client';
import type { AddressDto, AuthSessionSummary, AuthUser } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { isLocale, SOMALIA_REGIONS, translate, type Locale } from '@dukaamo/shared';
import {
  MobileButton,
  MobileLogo,
  MobileMenuItem,
  MobileSkeleton,
  MobileSwitch,
  MobileTextField,
  MobileVerifiedBadge,
} from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileProfileScreen() {
  const router = useRouter();
  const { theme, isDark, setMode } = useTheme();
  const [locale, setLocale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [sessions, setSessions] = useState<AuthSessionSummary[]>([]);

  const [fullName, setFullName] = useState('');
  const [preferredRegion, setPreferredRegion] = useState('Banadir');
  const [preferredCity, setPreferredCity] = useState('Mogadishu');

  const [label, setLabel] = useState('Home');
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [profileRes, addrList, sessionList] = await Promise.all([
        mobileApi.getProfile(),
        mobileApi.listAddresses(),
        mobileApi.listSessions().catch(() => [] as AuthSessionSummary[]),
      ]);
      setUser(profileRes.user);
      setAddresses(addrList);
      setSessions(sessionList);
      setFullName(profileRes.user.fullName);
      setRecipientName(profileRes.user.fullName);
      if (profileRes.user.phone) setPhone(profileRes.user.phone);
      if (isLocale(profileRes.preferences.preferredLocale)) {
        setLocale(profileRes.preferences.preferredLocale);
      }
      setPreferredRegion(profileRes.preferences.preferredRegion ?? 'Banadir');
      setPreferredCity(profileRes.preferences.preferredCity ?? 'Mogadishu');
    } catch (error) {
      setUser(null);
      setAddresses([]);
      setSessions([]);
      setErrorMessage(
        error instanceof DukaamoApiError && error.status === 401
          ? null
          : extractMobileError(error, 'Could not load profile and addresses'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveProfile() {
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await mobileApi.updateProfile({
        fullName,
        locale,
        preferredRegion,
        preferredCity,
      });
      setNotice('Profile & language saved.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to save profile'));
    } finally {
      setSaving(false);
    }
  }

  async function handleAddAddress() {
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const payload = {
        label,
        recipientName,
        phone,
        region: preferredRegion,
        city: preferredCity,
        streetAddress,
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
        isDefault: editingAddressId
          ? addresses.find((address) => address.id === editingAddressId)?.isDefault
          : true,
      };
      if (editingAddressId) {
        await mobileApi.updateAddress(editingAddressId, payload);
        setEditingAddressId(null);
      } else {
        await mobileApi.createAddress(payload);
      }
      setStreetAddress('');
      setLandmark('');
      setNotice(editingAddressId ? 'Delivery address updated.' : 'Delivery address added.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to add address'));
    } finally {
      setSaving(false);
    }
  }

  async function handleSetDefault(addressId: string) {
    setErrorMessage(null);
    try {
      await mobileApi.setDefaultAddress(addressId);
      setNotice('Default delivery address updated.');
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not set the default address'));
    }
  }

  async function handleDelete(addressId: string) {
    setErrorMessage(null);
    try {
      await mobileApi.deleteAddress(addressId);
      setNotice('Delivery address removed.');
      if (editingAddressId === addressId) setEditingAddressId(null);
      await loadData();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not remove the address'));
    }
  }

  function handleEditAddress(address: AddressDto) {
    setEditingAddressId(address.id);
    setLabel(address.label);
    setRecipientName(address.recipientName);
    setPhone(address.phone);
    setPreferredRegion(address.region);
    setPreferredCity(address.city);
    setStreetAddress(address.streetAddress);
    setLandmark(address.landmark ?? '');
    setNotice(null);
    setErrorMessage(null);
  }

  const initials = user
    ? user.fullName
        .split(' ')
        .filter(Boolean)
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '';
  const card = {
    backgroundColor: theme.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: theme.border,
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 8,
          }}
        >
          <MobileLogo inverted={isDark} showTagline={false} />
          <Link href="/" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
            {t('home')}
          </Link>
        </View>

        <Text style={{ fontSize: 22, fontWeight: '700', color: theme.text }}>
          {t('profilePreferences')}
        </Text>

        {notice ? (
          <View style={{ backgroundColor: theme.softMint, padding: 12, borderRadius: radii.sm }}>
            <Text style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>{notice}</Text>
          </View>
        ) : null}

        {errorMessage ? (
          <View
            style={{ backgroundColor: theme.dangerSurface, padding: 12, borderRadius: radii.sm }}
          >
            <Text style={{ color: theme.danger, fontSize: 13 }}>{errorMessage}</Text>
          </View>
        ) : null}

        {loading ? (
          <MobileSkeleton height={110} />
        ) : !user ? (
          <View
            style={{
              ...card,
              padding: 20,
              gap: 12,
            }}
          >
            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 15 }}>
              Sign in to manage your profile and Somalia delivery addresses.
            </Text>
            <MobileButton label={t('signIn')} onPress={() => router.push('/auth/login')} />
            <MobileButton
              label={t('signUp')}
              tone="secondary"
              onPress={() => router.push('/auth/register')}
            />
          </View>
        ) : (
          <>
            <View style={{ ...card, flexDirection: 'row', gap: 14, alignItems: 'center', padding: 18 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: theme.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 20 }}>
                  {initials || 'D'}
                </Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 18, fontWeight: '700', color: theme.text }} numberOfLines={1}>
                  {user.fullName}
                </Text>
                <Text style={{ fontSize: 13, color: theme.textMuted }} numberOfLines={1}>
                  {user.phone ?? user.email}
                </Text>
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <View
                    style={{
                      backgroundColor: theme.softMint,
                      borderWidth: 1,
                      borderColor: theme.mintBorder,
                      borderRadius: radii.pill,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                    }}
                  >
                    <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}>
                      {user.accountType}
                    </Text>
                  </View>
                  {user.emailVerified || user.phoneVerified ? (
                    <MobileVerifiedBadge label={t('verified')} />
                  ) : null}
                </View>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: '700',
                  color: theme.textMuted,
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                }}
              >
                {t('settings')}
              </Text>
              <View style={{ ...card, overflow: 'hidden' }}>
                <MobileMenuItem
                  icon="language-outline"
                  label={t('language')}
                  value={locale === 'so' ? 'Af-Soomaali' : 'English'}
                  onPress={() => router.push('/account/settings')}
                />
                <MobileMenuItem
                  icon="moon-outline"
                  label="Appearance"
                  subtitle={isDark ? 'Dark mode' : 'Light mode'}
                  trailing={
                    <MobileSwitch
                      value={isDark}
                      onValueChange={(next) => setMode(next ? 'dark' : 'light')}
                      label="Dark mode"
                    />
                  }
                  onPress={() => router.push('/account/settings')}
                />
                <MobileMenuItem
                  icon="phone-portrait-outline"
                  label={t('activeSessions')}
                  value={`${sessions.length}`}
                  onPress={() => router.push('/account/settings')}
                />
                <MobileMenuItem
                  icon="shield-checkmark-outline"
                  label={t('accountSecurity')}
                  onPress={() => router.push('/account/security')}
                  isLast
                />
              </View>
            </View>

            <View style={{ ...card, padding: 18, gap: 14 }}>
              <MobileTextField label={t('fullName')} value={fullName} onChangeText={setFullName} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {(['en', 'so'] as const).map((lang) => (
                  <View key={lang} style={{ flex: 1 }}>
                    <MobileButton
                      label={lang === 'en' ? 'English (EN)' : 'Af-Soomaali (SO)'}
                      tone={locale === lang ? 'primary' : 'secondary'}
                      onPress={() => setLocale(lang)}
                    />
                  </View>
                ))}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {SOMALIA_REGIONS.map((region) => {
                    const active = preferredRegion === region.nameEn;
                    return (
                      <View
                        key={region.code}
                        style={{
                          borderRadius: 999,
                          borderWidth: 1,
                          borderColor: active ? theme.primary : theme.border,
                          backgroundColor: active ? theme.primary : theme.surface,
                        }}
                      >
                        <Text
                          onPress={() => {
                            setPreferredRegion(region.nameEn);
                            setPreferredCity(region.cities[0] ?? 'Mogadishu');
                          }}
                          style={{
                            color: active ? '#FFFFFF' : theme.text,
                            fontSize: 12,
                            fontWeight: '600',
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                          }}
                        >
                          {region.cities[0]}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>

              <MobileButton
                label={t('saveProfile')}
                onPress={() => {
                  void handleSaveProfile();
                }}
                disabled={saving}
              />
            </View>

            <View style={{ ...card, padding: 18, gap: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>
                {t('savedAddresses')} ({addresses.length})
              </Text>
              {addresses.map((address) => (
                <View
                  key={address.id}
                  style={{
                    padding: 12,
                    borderRadius: radii.md,
                    borderWidth: 1,
                    borderColor: address.isDefault ? theme.primary : theme.border,
                    backgroundColor: address.isDefault ? theme.softMint : theme.surface,
                    gap: 6,
                  }}
                >
                  <Text style={{ fontWeight: '700', color: theme.text }}>
                    {address.label} {address.isDefault ? `(${t('defaultAddress')})` : ''}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {address.streetAddress} · {address.city}, {address.region}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <MobileButton
                        label="Edit"
                        tone="secondary"
                        onPress={() => handleEditAddress(address)}
                      />
                    </View>
                    {!address.isDefault ? (
                      <View style={{ flex: 1 }}>
                        <MobileButton
                          label={t('setAsDefault')}
                          tone="secondary"
                          onPress={() => {
                            void handleSetDefault(address.id);
                          }}
                        />
                      </View>
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <MobileButton
                        label={t('removeAddress')}
                        tone="danger"
                        onPress={() => {
                          void handleDelete(address.id);
                        }}
                      />
                    </View>
                  </View>
                </View>
              ))}

              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text, marginTop: 6 }}>
                {editingAddressId ? 'Edit delivery address' : t('addNewAddress')}
              </Text>
              <MobileTextField label={t('addressLabel')} value={label} onChangeText={setLabel} />
              <MobileTextField
                label={t('recipientName')}
                value={recipientName}
                onChangeText={setRecipientName}
              />
              <MobileTextField
                label={t('phoneNumber')}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <MobileTextField
                label={t('streetAddressLabel')}
                value={streetAddress}
                onChangeText={setStreetAddress}
                placeholder="Maka Al Mukarama Rd"
              />
              <MobileTextField
                label={t('landmarkLabel')}
                value={landmark}
                onChangeText={setLandmark}
                placeholder="Near KM4"
              />
              <MobileButton
                label={editingAddressId ? 'Update address' : t('saveAddress')}
                tone="accent"
                onPress={() => {
                  void handleAddAddress();
                }}
                disabled={saving}
              />
              {editingAddressId ? (
                <MobileButton
                  label="Cancel edit"
                  tone="secondary"
                  onPress={() => setEditingAddressId(null)}
                />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
