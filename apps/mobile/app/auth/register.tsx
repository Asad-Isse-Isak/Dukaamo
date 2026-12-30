import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Platform, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { radii } from '@dukaamo/design-tokens';
import { translate, type Locale } from '@dukaamo/shared';
import { MobileButton, MobileLogo, MobileTextField } from '../../components/ui';
import { extractMobileError, mobileApi, saveMobileTokens } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileRegisterScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [accountType, setAccountType] = useState<'CUSTOMER' | 'SELLER'>('CUSTOMER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  async function handleRegister() {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const response = await mobileApi.register({
        fullName,
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        password,
        accountType,
        locale,
        clientApp: 'marketplace-mobile',
        deviceName: `DUKAAMO Mobile (${Platform.OS})`,
      });
      await saveMobileTokens(response.accessToken, response.refreshToken);
      const channel = phone.trim() ? 'PHONE' : 'EMAIL';
      const target = response.user.phone ?? response.user.email ?? '';
      router.replace({
        pathname: '/auth/verify',
        params: {
          channel,
          target,
          ...(response.devOtpPreview ? { preview: response.devOtpPreview } : {}),
        },
      });
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 18, flexGrow: 1, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
          <MobileLogo inverted={false} />
          <Pressable
            onPress={() => setLocale((prev) => (prev === 'en' ? 'so' : 'en'))}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: radii.sm,
              backgroundColor: theme.softMint,
              borderWidth: 1,
              borderColor: theme.mintBorder,
            }}
          >
            <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
              {locale.toUpperCase()}
            </Text>
          </Pressable>
        </View>

        <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 20, gap: 14 }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: theme.text }}>{t('signUp')}</Text>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {(['CUSTOMER', 'SELLER'] as const).map((option) => {
              const active = accountType === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => setAccountType(option)}
                  style={{
                    flex: 1,
                    padding: 12,
                    borderRadius: radii.md,
                    borderWidth: active ? 2 : 1,
                    borderColor: active ? theme.primary : theme.border,
                    backgroundColor: active ? theme.softMint : theme.surface,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 12 }}>
                    {option === 'CUSTOMER' ? t('customerRoleOption') : t('sellerRoleOption')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <MobileTextField label={t('fullName')} value={fullName} onChangeText={setFullName} placeholder="Hodan Warsame" />
          <MobileTextField
            label={t('emailAddress')}
            value={email}
            onChangeText={setEmail}
            placeholder="hodan@dukaamo.so"
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <MobileTextField
            label={t('phoneNumber')}
            value={phone}
            onChangeText={setPhone}
            placeholder="+252615001122"
            keyboardType="phone-pad"
          />
          <MobileTextField
            label={t('password')}
            value={password}
            onChangeText={setPassword}
            placeholder="8+ chars (A-Z, a-z, 0-9)"
            secureTextEntry
            autoCapitalize="none"
          />

          {errorMessage ? (
            <View style={{ backgroundColor: theme.dangerSurface, padding: 12, borderRadius: radii.sm }}>
              <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
            </View>
          ) : null}

          <MobileButton
            label={submitting ? t('loading') : t('signUp')}
            tone="accent"
            onPress={() => {
              void handleRegister();
            }}
            disabled={submitting}
          />

          <Link href="/auth/login" style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}>
            {t('signIn')}
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
