import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Platform, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { DukaamoApiError } from '@dukaamo/api-client';
import { radii } from '@dukaamo/design-tokens';
import { translate, type Locale } from '@dukaamo/shared';
import { MobileButton, MobileLogo, MobileTextField } from '../../components/ui';
import { extractMobileError, mobileApi, saveMobileTokens } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileLoginScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  async function handleLogin() {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const response = await mobileApi.login({
        identifier,
        password,
        ...(needsMfa && totpCode ? { totpCode } : {}),
        clientApp: 'marketplace-mobile',
        deviceName: `DUKAAMO Mobile (${Platform.OS})`,
      });
      await saveMobileTokens(response.accessToken, response.refreshToken);
      router.replace(response.user.accountType === 'SELLER' ? '/seller' : '/account/security');
    } catch (error) {
      if (error instanceof DukaamoApiError && error.code === 'MFA_REQUIRED') {
        setNeedsMfa(true);
        setErrorMessage('Enter your 6-digit authenticator code.');
      } else {
        setErrorMessage(extractMobileError(error, 'Sign in failed'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 18, flexGrow: 1, justifyContent: 'center' }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 8,
          }}
        >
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

        <View
          style={{
            backgroundColor: theme.surface,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: theme.border,
            padding: 20,
            gap: 16,
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: '700', color: theme.text }}>
            {t('signIn')}
          </Text>
          <Text style={{ fontSize: 13, color: theme.textMuted }}>
            Shared customer & seller sign-in for DUKAAMO Mobile.
          </Text>

          <MobileTextField
            label={t('emailOrPhone')}
            value={identifier}
            onChangeText={setIdentifier}
            placeholder="hodan@dukaamo.so or +252615001122"
            autoCapitalize="none"
          />
          <MobileTextField
            label={t('password')}
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            autoCapitalize="none"
          />
          {needsMfa ? (
            <MobileTextField
              label={t('authenticatorCode')}
              value={totpCode}
              onChangeText={setTotpCode}
              placeholder="123456"
              keyboardType="number-pad"
            />
          ) : null}

          {errorMessage ? (
            <View
              style={{ backgroundColor: theme.dangerSurface, padding: 12, borderRadius: radii.sm }}
            >
              <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
            </View>
          ) : null}

          <MobileButton
            label={submitting ? t('loading') : t('signIn')}
            onPress={() => {
              void handleLogin();
            }}
            disabled={submitting}
          />

          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <Link
              href="/auth/register"
              style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}
            >
              {t('signUp')}
            </Link>
            <Link
              href="/auth/forgot-password"
              style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}
            >
              {t('forgotPassword')}
            </Link>
            <Link
              href="/auth/verify"
              style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}
            >
              {t('verifyAccount')}
            </Link>
          </View>
        </View>

        <Link href="/" style={{ color: theme.primary, fontWeight: '600', fontSize: 14 }}>
          {t('home')}
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}
