import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { MobileButton, MobileLogo, MobileTextField } from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileForgotPasswordScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function requestReset() {
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await mobileApi.forgotPassword({ identifier: identifier.trim() });
      setDevOtpPreview(response.devOtpPreview ?? null);
      setResetRequested(true);
      setNotice('If the account exists, a reset code has been sent.');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not request a password reset'));
    } finally {
      setSubmitting(false);
    }
  }

  async function resetPassword() {
    setSubmitting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      await mobileApi.resetPassword({ identifier: identifier.trim(), code, newPassword });
      router.replace('/auth/login');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not reset the password'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 18, flexGrow: 1, justifyContent: 'center' }}>
        <MobileLogo inverted={false} />
        <View
          style={{
            backgroundColor: theme.surface,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: theme.border,
            padding: 20,
            gap: 14,
          }}
        >
          <Text style={{ fontSize: 22, fontWeight: '700', color: theme.text }}>
            {translate('en', 'forgotPassword')}
          </Text>
          <MobileTextField
            label={translate('en', 'emailOrPhone')}
            value={identifier}
            onChangeText={setIdentifier}
            editable={!resetRequested}
            autoCapitalize="none"
          />
          {resetRequested ? (
            <>
              <MobileTextField
                label={translate('en', 'verificationCode')}
                value={code}
                onChangeText={setCode}
                keyboardType="number-pad"
              />
              <MobileTextField
                label="New password"
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                autoCapitalize="none"
              />
            </>
          ) : null}
          {devOtpPreview ? (
            <Text style={{ color: theme.primary, fontSize: 13 }}>
              Development reset code: {devOtpPreview}
            </Text>
          ) : null}
          {notice ? (
            <Text style={{ color: theme.primary, fontSize: 13 }}>{notice}</Text>
          ) : null}
          {errorMessage ? (
            <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
          ) : null}
          <MobileButton
            label={resetRequested ? 'Reset password' : 'Send reset code'}
            onPress={() => {
              void (resetRequested ? resetPassword() : requestReset());
            }}
            disabled={submitting}
          />
          <Link
            href="/auth/login"
            style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}
          >
            {translate('en', 'signIn')}
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
