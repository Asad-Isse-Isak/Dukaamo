import { useEffect, useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import { MobileButton, MobileLogo, MobileTextField } from '../../components/ui';
import { extractMobileError, mobileApi } from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileVerifyScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ channel?: string; target?: string; preview?: string }>();
  const [channel, setChannel] = useState<'EMAIL' | 'PHONE'>('PHONE');
  const [target, setTarget] = useState('');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (params.channel === 'EMAIL' || params.channel === 'PHONE') {
      setChannel(params.channel);
    }
    if (typeof params.target === 'string') {
      setTarget(params.target);
    }
    if (typeof params.preview === 'string') {
      setPreview(params.preview);
    }
  }, [params.channel, params.preview, params.target]);

  async function handleVerify() {
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await mobileApi.verifyCode({ channel, target, code });
      router.replace('/account/security');
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Verification failed'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setErrorMessage(null);
    try {
      const res = await mobileApi.requestVerification({ channel, target });
      setPreview(res.devOtpPreview ?? null);
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Failed to resend code'));
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 18, flexGrow: 1, justifyContent: 'center' }}>
        <MobileLogo inverted={false} />
        <View style={{ backgroundColor: theme.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: theme.border, padding: 20, gap: 14 }}>
          <Text style={{ fontSize: 22, fontWeight: '700', color: theme.text }}>
            {translate('en', 'verifyAccount')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <MobileButton
              label="PHONE"
              tone={channel === 'PHONE' ? 'primary' : 'secondary'}
              onPress={() => setChannel('PHONE')}
            />
            <MobileButton
              label="EMAIL"
              tone={channel === 'EMAIL' ? 'primary' : 'secondary'}
              onPress={() => setChannel('EMAIL')}
            />
          </View>
          <MobileTextField
            label={channel === 'PHONE' ? translate('en', 'phoneNumber') : translate('en', 'emailAddress')}
            value={target}
            onChangeText={setTarget}
            autoCapitalize="none"
          />
          <MobileTextField
            label={translate('en', 'verificationCode')}
            value={code}
            onChangeText={setCode}
            placeholder="123456"
            keyboardType="number-pad"
          />
          {preview ? (
            <View style={{ backgroundColor: theme.softMint, padding: 10, borderRadius: radii.sm }}>
              <Text style={{ color: theme.primary, fontWeight: '600', fontSize: 12 }}>
                Dev OTP preview: {preview}
              </Text>
            </View>
          ) : null}
          {errorMessage ? (
            <View style={{ backgroundColor: theme.dangerSurface, padding: 10, borderRadius: radii.sm }}>
              <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
            </View>
          ) : null}
          <MobileButton label={translate('en', 'verifyAccount')} onPress={() => { void handleVerify(); }} disabled={submitting} />
          <MobileButton label={translate('en', 'resendCode')} tone="secondary" onPress={() => { void handleResend(); }} />
          <Link href="/auth/login" style={{ color: theme.primary, fontWeight: '600', fontSize: 13 }}>
            {translate('en', 'signIn')}
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
