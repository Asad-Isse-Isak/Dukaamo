'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { Button, Logo, TextField, VerifiedBadge } from '@dukaamo/ui';
import { translate } from '@dukaamo/shared';
import { adminApi, extractAdminError } from '../../lib/admin-auth-client';

export default function AdminLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [mfaSetupRequired, setMfaSetupRequired] = useState(false);
  const [manualSecret, setManualSecret] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleCredentialsSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await adminApi.adminLogin({
        identifier,
        password,
        clientApp: 'admin-web',
        deviceName: typeof navigator !== 'undefined' ? navigator.platform : 'Admin Browser',
      });

      if (response.mfaRequired) {
        setChallengeToken(response.challengeToken);
        setMfaSetupRequired(Boolean(response.mfaSetupRequired));
        setManualSecret(response.manualSecret ?? null);
      } else {
        router.replace('/');
      }
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'Admin sign in failed'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMfaSubmit(event: FormEvent) {
    event.preventDefault();
    if (!challengeToken) return;
    setSubmitting(true);
    setErrorMessage(null);

    try {
      await adminApi.verifyAdminMfa({
        challengeToken,
        code,
        deviceName: typeof navigator !== 'undefined' ? navigator.platform : 'Admin Browser',
      });
      router.replace('/');
    } catch (error) {
      setErrorMessage(extractAdminError(error, 'MFA verification failed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#F8FAFC',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <div className="dk-card" style={{ width: '100%', maxWidth: 460, padding: '32px 28px', display: 'grid', gap: 20, background: '#FFFFFF' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Logo size="md" />
          <VerifiedBadge label="Super Admin Portal" />
        </div>

        <div style={{ display: 'grid', gap: 6 }}>
          <h1 className="dk-h1" style={{ margin: 0 }}>
            {translate('en', 'adminPortalLogin')}
          </h1>
          <p className="dk-caption" style={{ margin: 0, fontSize: 13 }}>
            {translate('en', 'adminPortalNotice')}
          </p>
        </div>

        {!challengeToken ? (
          <form onSubmit={handleCredentialsSubmit} style={{ display: 'grid', gap: 16 }}>
            <TextField
              id="admin-identifier"
              label={translate('en', 'emailAddress')}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="admin@dukaamo.so"
              required
            />
            <TextField
              id="admin-password"
              label={translate('en', 'password')}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              required
            />

            {errorMessage ? (
              <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13 }}>
                {errorMessage}
              </div>
            ) : null}

            <Button type="submit" variant="primary" size="lg" loading={submitting}>
              <Lock size={16} aria-hidden="true" />
              {translate('en', 'signIn')}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleMfaSubmit} style={{ display: 'grid', gap: 16 }}>
            {mfaSetupRequired && manualSecret ? (
              <div style={{ padding: 14, borderRadius: 12, background: '#F0FDF4', border: '1px solid #A7F3D0', color: '#064E3B', fontSize: 13, display: 'grid', gap: 6 }}>
                <strong>Initial Admin MFA Enrollment Required</strong>
                <span>Add this secret to your authenticator app:</span>
                <code>{manualSecret}</code>
              </div>
            ) : (
              <div style={{ padding: 12, borderRadius: 12, background: '#F0FDF4', color: '#064E3B', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Enter the 6-digit code from your Admin Authenticator app.</span>
              </div>
            )}

            <TextField
              id="admin-mfa-code"
              label={translate('en', 'authenticatorCode')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              required
            />

            {errorMessage ? (
              <div role="alert" style={{ padding: '10px 14px', borderRadius: 10, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13 }}>
                {errorMessage}
              </div>
            ) : null}

            <Button type="submit" variant="primary" size="lg" loading={submitting}>
              {translate('en', 'verifyMfa')}
            </Button>
          </form>
        )}

        <Link href="/" style={{ fontSize: 13, color: '#064E3B', fontWeight: 600 }}>
          ← {translate('en', 'overview')}
        </Link>
      </div>
    </main>
  );
}
