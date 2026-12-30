'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Button, TextField } from '@dukaamo/ui';
import { translate, type Locale } from '@dukaamo/shared';
import { AuthShell } from '../../../components/auth-shell';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [devPreview, setDevPreview] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  async function handleRequest(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await marketplaceApi.forgotPassword({ identifier });
      setDevPreview(res.devOtpPreview ?? null);
      setStep('reset');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to request password reset'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReset(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await marketplaceApi.resetPassword({ identifier, code, newPassword });
      router.push('/auth/login');
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Password reset failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      locale={locale}
      onLocaleChange={setLocale}
      title={t('resetPassword')}
      subtitle="Recover your DUKAAMO password securely."
    >
      {step === 'request' ? (
        <form onSubmit={handleRequest} style={{ display: 'grid', gap: 16 }}>
          <TextField
            id="forgot-identifier"
            label={t('emailOrPhone')}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
          {errorMessage ? (
            <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: '#FEF2F2', color: '#B91C1C', fontSize: 13 }}>
              {errorMessage}
            </div>
          ) : null}
          <Button type="submit" variant="primary" size="lg" loading={submitting}>
            {t('sendCode')}
          </Button>
          <Link href="/auth/login" style={{ color: '#064E3B', fontSize: 13, fontWeight: 600 }}>
            ← {t('signIn')}
          </Link>
        </form>
      ) : (
        <form onSubmit={handleReset} style={{ display: 'grid', gap: 16 }}>
          {devPreview ? (
            <div style={{ padding: '10px 14px', borderRadius: 10, background: '#F0FDF4', color: '#064E3B', fontSize: 13, fontWeight: 600 }}>
              Dev OTP preview (non-production only): <code>{devPreview}</code>
            </div>
          ) : null}
          <TextField
            id="reset-code"
            label={t('verificationCode')}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <TextField
            id="reset-password"
            label={t('password')}
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New strong password (8+ chars)"
            required
          />
          {errorMessage ? (
            <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: '#FEF2F2', color: '#B91C1C', fontSize: 13 }}>
              {errorMessage}
            </div>
          ) : null}
          <Button type="submit" variant="primary" size="lg" loading={submitting}>
            {t('resetPassword')}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
