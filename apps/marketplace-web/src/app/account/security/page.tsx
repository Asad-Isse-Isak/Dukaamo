'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Laptop, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import type { AuthSessionSummary, MfaSetupResponse } from '@dukaamo/types';
import { Button, Skeleton, TextField, VerifiedBadge } from '@dukaamo/ui';
import { isLocale, translate, type Locale } from '@dukaamo/shared';
import { extractErrorMessage, marketplaceApi } from '../../../lib/auth-client';
import { useRequireAuth } from '../../../lib/use-require-auth';
import { DashboardAuthGate } from '../../../components/dashboard-shell';

export default function AccountSecurityPage() {
  const router = useRouter();
  const { loading: authLoading, user, access, error: authError } = useRequireAuth();
  const [locale, setLocale] = useState<Locale>('en');
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [sessions, setSessions] = useState<AuthSessionSummary[]>([]);
  const [mfaSetup, setMfaSetup] = useState<MfaSetupResponse | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  useEffect(() => {
    if (user && isLocale(user.locale)) {
      setLocale(user.locale);
    }
  }, [user]);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    setErrorMessage(null);
    try {
      const sessionsRes = await marketplaceApi.listSessions();
      setSessions(sessionsRes);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to load your active sessions'));
      setSessions([]);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadSessions();
    }
  }, [user, loadSessions]);

  async function handleRevokeSession(sessionId: string) {
    setErrorMessage(null);
    try {
      await marketplaceApi.revokeSession(sessionId);
      setNotice('Session revoked.');
      await loadSessions();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to revoke session'));
    }
  }

  async function handleRevokeOthers() {
    setErrorMessage(null);
    try {
      const res = await marketplaceApi.revokeOtherSessions();
      setNotice(`Signed out ${res.revokedCount} other session(s).`);
      await loadSessions();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to revoke other sessions'));
    }
  }

  async function handleSetupMfa() {
    setErrorMessage(null);
    try {
      const setup = await marketplaceApi.setupMfa();
      setMfaSetup(setup);
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to initialize 2FA'));
    }
  }

  async function handleEnableMfa(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      await marketplaceApi.enableMfa(mfaCode);
      setMfaSetup(null);
      setMfaCode('');
      setNotice('Two-factor authentication enabled.');
      await loadSessions();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Invalid 2FA verification code'));
    }
  }

  async function handleDisableMfa(event: FormEvent) {
    event.preventDefault();
    setErrorMessage(null);
    try {
      await marketplaceApi.disableMfa(mfaCode);
      setMfaCode('');
      setNotice('Two-factor authentication disabled.');
      await loadSessions();
    } catch (error) {
      setErrorMessage(extractErrorMessage(error, 'Failed to disable 2FA'));
    }
  }

  async function handleLogout() {
    await marketplaceApi.logout().catch(() => undefined);
    router.push('/auth/login');
  }

  if (authLoading || !user) {
    return <DashboardAuthGate loading={authLoading} error={authError} />;
  }

  return (
    <main style={{ minHeight: '100vh', background: '#F5F9F7', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <section style={{ maxWidth: 920, margin: '0 auto', padding: '32px 24px 64px', display: 'grid', gap: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 className="dk-h1" style={{ margin: 0 }}>
              {t('accountSecurity')}
            </h1>
            <p className="dk-caption" style={{ margin: '4px 0 0', fontSize: 13 }}>
              Manage identity verification, two-factor authentication, and active sessions.
            </p>
          </div>
          {user ? (
            <Button variant="secondary" size="sm" onClick={handleLogout}>
              <LogOut size={15} aria-hidden="true" />
              {t('signOut')}
            </Button>
          ) : null}
        </div>

        {notice ? (
          <div style={{ padding: '12px 16px', borderRadius: 12, background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#065F46', fontSize: 13, fontWeight: 600 }}>
            {notice}
          </div>
        ) : null}

        {errorMessage ? (
          <div role="alert" style={{ padding: '12px 16px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>
            {errorMessage}
          </div>
        ) : null}

        {authLoading ? (
          <div className="dk-card" style={{ padding: 24, display: 'grid', gap: 12 }}>
            <Skeleton height={24} width="40%" />
            <Skeleton height={18} width="65%" />
            <Skeleton height={64} />
          </div>
        ) : authError ? (
          <div role="alert" className="dk-card" style={{ padding: 28, display: 'grid', gap: 14, borderColor: '#FECACA', background: '#FEF2F2' }}>
            <h2 className="dk-h2" style={{ margin: 0, color: '#B91C1C' }}>
              Could not load your account
            </h2>
            <p className="dk-body" style={{ margin: 0, color: '#7F1D1D' }}>
              {authError}
            </p>
          </div>
        ) : user ? (
          <>
            <div className="dk-card" style={{ padding: 22, display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <div className="dk-h2" style={{ margin: 0 }}>
                    {user.fullName}
                  </div>
                  <div className="dk-caption" style={{ fontSize: 13 }}>
                    {user.email ?? user.phone} · {user.accountType} · {user.status}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {user.emailVerified || user.phoneVerified ? (
                    <VerifiedBadge label={t('verified')} />
                  ) : (
                    <Link href="/auth/verify" className="dk-btn dk-btn-accent dk-btn-sm">
                      {t('verifyAccount')}
                    </Link>
                  )}
                </div>
              </div>
              {access ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 6, borderTop: '1px solid #E2E8F0' }}>
                  {access.roles.map((role) => (
                    <span key={role} className="dk-badge dk-badge-verified">
                      Role: {role}
                    </span>
                  ))}
                  {access.permissions.map((perm) => (
                    <span key={perm} className="dk-badge dk-badge-retail">
                      {perm}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="dk-card" style={{ padding: 22, display: 'grid', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <h2 className="dk-h3" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ShieldCheck size={18} color="#064E3B" aria-hidden="true" />
                  {t('twoFactorAuth')}
                </h2>
                <span className={user.mfaEnabled ? 'dk-badge dk-badge-verified' : 'dk-badge dk-badge-retail'}>
                  {user.mfaEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </div>

              {!user.mfaEnabled && !mfaSetup ? (
                <div>
                  <Button variant="primary" size="sm" onClick={handleSetupMfa}>
                    {t('enableMfa')}
                  </Button>
                </div>
              ) : null}

              {mfaSetup ? (
                <form onSubmit={handleEnableMfa} style={{ display: 'grid', gap: 12, padding: 16, borderRadius: 12, background: '#F0FDF4', border: '1px solid #A7F3D0' }}>
                  <div style={{ fontSize: 13, color: '#064E3B', fontWeight: 600 }}>
                    Add this secret key in your authenticator app: <code>{mfaSetup.secret}</code>
                  </div>
                  <div style={{ fontSize: 12, color: '#475569' }}>
                    Save backup codes offline: {mfaSetup.backupCodes.join(' · ')}
                  </div>
                  <TextField
                    id="mfa-enable-code"
                    label={t('authenticatorCode')}
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    required
                  />
                  <Button type="submit" variant="primary" size="sm">
                    {t('verifyMfa')}
                  </Button>
                </form>
              ) : null}

              {user.mfaEnabled ? (
                <form onSubmit={handleDisableMfa} style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 220 }}>
                    <TextField
                      id="mfa-disable-code"
                      label={t('authenticatorCode')}
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="123456"
                      required
                    />
                  </div>
                  <Button type="submit" variant="danger" size="sm">
                    {t('disableMfa')}
                  </Button>
                </form>
              ) : null}
            </div>

            <div className="dk-card" style={{ padding: 22, display: 'grid', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <h2 className="dk-h3" style={{ margin: 0 }}>
                  {t('activeSessions')} ({loadingSessions ? '…' : sessions.length})
                </h2>
                {sessions.length > 1 ? (
                  <Button variant="secondary" size="sm" onClick={handleRevokeOthers}>
                    {t('revokeOtherSessions')}
                  </Button>
                ) : null}
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                {sessions.map((session) => (
                  <div
                    key={session.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      padding: 14,
                      borderRadius: 12,
                      border: '1px solid #E2E8F0',
                      background: session.isCurrent ? '#F0FDF4' : '#FFFFFF',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      {session.clientApp === 'marketplace-mobile' ? (
                        <Smartphone size={18} color="#064E3B" aria-hidden="true" />
                      ) : (
                        <Laptop size={18} color="#064E3B" aria-hidden="true" />
                      )}
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14, color: '#0F172A' }}>
                          {session.deviceName || session.clientApp || 'Browser session'}{' '}
                          {session.isCurrent ? `(${t('currentDevice')})` : ''}
                        </div>
                        <div className="dk-caption">
                          IP: {session.ipAddress ?? '—'} · Created {new Date(session.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>
                    {!session.isCurrent ? (
                      <Button variant="danger" size="sm" onClick={() => handleRevokeSession(session.id)}>
                        {t('revokeSession')}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : null}
      </section>
    </main>
  );
}
