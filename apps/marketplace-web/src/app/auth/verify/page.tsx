'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Button, TextField } from '@dukaamo/ui';
import { translate, type Locale } from '@dukaamo/shared';
import { AuthShell } from '../../../components/auth-shell';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { resolveDashboardHome } from '../../../lib/use-require-auth';

export default function VerifyAccountPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [channel, setChannel] = useState<'EMAIL' | 'PHONE'>('EMAIL');
  const [target, setTarget] = useState('');
  const [code, setCode] = useState('');
  const [devPreview, setDevPreview] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const ch = params.get('channel');
    if (ch === 'PHONE' || ch === 'EMAIL') setChannel(ch);
    const tgt = params.get('target');
    if (tgt) setTarget(tgt);
    const prev = params.get('preview');
    if (prev) setDevPreview(prev);
  }, []);

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await marketplaceApi.verifyCode({ channel, target, code });
      const destination = resolveDashboardHome(result.user?.accountType);
      setStatusMessage('Verification completed. Redirecting to your dashboard…');
      router.replace(destination);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Verification failed'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await marketplaceApi.requestVerification({ channel, target });
      setDevPreview(res.devOtpPreview ?? null);
      setStatusMessage('Verification code sent.');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to send code'));
    }
  }

  return (
    <AuthShell
      locale={locale}
      onLocaleChange={setLocale}
      title={t('verifyAccount')}
      subtitle="Confirm ownership of your email or phone number."
    >
      <form onSubmit={handleVerify} style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', gap: 10 }}>
          {(['EMAIL', 'PHONE'] as const).map((item) => (
            <Button
              key={item}
              type="button"
              variant={channel === item ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setChannel(item)}
            >
              {item}
            </Button>
          ))}
        </div>

        <TextField
          id="verify-target"
          label={channel === 'PHONE' ? t('phoneNumber') : t('emailAddress')}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          required
        />

        <TextField
          id="verify-code"
          label={t('verificationCode')}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="123456"
          required
        />

        {devPreview ? (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 10,
              background: '#F0FDF4',
              border: '1px solid #A7F3D0',
              color: '#064E3B',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            Dev OTP preview (non-production only): <code>{devPreview}</code>
          </div>
        ) : null}

        {statusMessage ? (
          <div style={{ padding: '10px 14px', borderRadius: 10, background: '#ECFDF5', color: '#065F46', fontSize: 13 }}>
            {statusMessage}
          </div>
        ) : null}

        {errorMessage ? (
          <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: '#FEF2F2', color: '#B91C1C', fontSize: 13 }}>
            {errorMessage}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button type="submit" variant="primary" size="lg" loading={submitting}>
            {t('verifyAccount')}
          </Button>
          <Button type="button" variant="secondary" size="lg" onClick={handleResend}>
            {t('resendCode')}
          </Button>
        </div>
      </form>
    </AuthShell>
  );
}
