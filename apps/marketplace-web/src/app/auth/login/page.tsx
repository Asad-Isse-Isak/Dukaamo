'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { TextField } from '@dukaamo/ui';
import { DukaamoApiError } from '@dukaamo/api-client';
import { translate, type Locale } from '@dukaamo/shared';
import { AuthShell } from '../../../components/auth-shell';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { isSafeNextPath, resolveDashboardHome } from '../../../lib/use-require-auth';

export default function LoginPage() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('en');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  // If the visitor already holds a valid session, send them straight to their dashboard.
  useEffect(() => {
    let active = true;
    marketplaceApi
      .me()
      .then((res) => {
        if (!active) return;
        const nextParam =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search).get('next')
            : null;
        const target =
          isSafeNextPath(nextParam, res.user.accountType) ??
          resolveDashboardHome(res.user.accountType);
        router.replace(target);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const nextParam =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('next') : null;
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await marketplaceApi.login({
        identifier,
        password,
        ...(needsMfa && totpCode ? { totpCode } : {}),
        clientApp: 'marketplace-web',
        deviceName: typeof navigator !== 'undefined' ? navigator.platform : 'Web browser',
      });
      const target =
        isSafeNextPath(nextParam, response.user.accountType) ??
        resolveDashboardHome(response.user.accountType);
      router.replace(target);
    } catch (error) {
      if (error instanceof DukaamoApiError && error.code === 'MFA_REQUIRED') {
        setNeedsMfa(true);
        setErrorMessage('Enter your 6-digit authenticator code to finish signing in.');
      } else {
        setErrorMessage(extractErrorMessage(error, 'Sign in failed'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      locale={locale}
      onLocaleChange={setLocale}
      title={t('signIn')}
      subtitle="Sign in to access your Buyer Dashboard or Seller Center."
    >
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
        <TextField
          id="login-identifier"
          label={t('emailOrPhone')}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="hodan@dukaamo.so or +252615001122"
          required
        />
        <TextField
          id="login-password"
          label={t('password')}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          required
        />
        {needsMfa ? (
          <TextField
            id="login-mfa-code"
            label={t('authenticatorCode')}
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            placeholder="123456"
            required
          />
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#B91C1C',
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            {errorMessage}
          </div>
        ) : null}

        <button
          type="submit"
          className="dk-pill-btn dk-pill-btn-primary"
          disabled={submitting}
          style={{ minHeight: 48, fontSize: 15, width: '100%' }}
        >
          {submitting ? 'Signing in…' : t('signIn')}
        </button>

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, fontSize: 13.5 }}>
          <Link href="/auth/forgot-password" style={{ color: '#0E5A43', fontWeight: 600, textDecoration: 'none' }}>
            {t('forgotPassword')}
          </Link>
          <Link href="/auth/register" style={{ color: '#0E5A43', fontWeight: 700, textDecoration: 'none' }}>
            {t('signUp')} →
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
