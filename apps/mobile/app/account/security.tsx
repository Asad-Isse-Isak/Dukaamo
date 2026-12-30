import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';
import { DukaamoApiError } from '@dukaamo/api-client';
import type {
  AccessControlSummary,
  AuthSessionSummary,
  AuthUser,
  MfaSetupResponse,
} from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { translate } from '@dukaamo/shared';
import {
  MobileButton,
  MobileLogo,
  MobileSkeleton,
  MobileTextField,
  MobileVerifiedBadge,
} from '../../components/ui';
import {
  clearMobileTokens,
  extractMobileError,
  getStoredRefreshToken,
  mobileApi,
} from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileSecurityScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [sessions, setSessions] = useState<AuthSessionSummary[]>([]);
  const [mfaSetup, setMfaSetup] = useState<MfaSetupResponse | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const [meRes, sessionList, accessRes] = await Promise.all([
        mobileApi.me(),
        mobileApi.listSessions(),
        mobileApi.getMyAccess(),
      ]);
      setUser(meRes.user);
      setSessions(sessionList);
      setAccess(accessRes);
    } catch (error) {
      setUser(null);
      setAccess(null);
      setSessions([]);
      setErrorMessage(
        error instanceof DukaamoApiError && error.status === 401
          ? null
          : extractMobileError(error, 'Could not load account security'),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  async function handleLogout() {
    const refreshToken = await getStoredRefreshToken();
    await mobileApi.logout(refreshToken ?? undefined).catch(() => undefined);
    await clearMobileTokens();
    router.replace('/auth/login');
  }

  async function handleRevokeSession(sessionId: string) {
    setErrorMessage(null);
    try {
      await mobileApi.revokeSession(sessionId);
      setNotice('Session revoked.');
      await loadAccount();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not revoke session'));
    }
  }

  async function handleRevokeOthers() {
    setErrorMessage(null);
    try {
      const result = await mobileApi.revokeOtherSessions();
      setNotice(`Signed out ${result.revokedCount} other session(s).`);
      await loadAccount();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not revoke other sessions'));
    }
  }

  async function handleSetupMfa() {
    setSaving(true);
    setErrorMessage(null);
    try {
      setMfaSetup(await mobileApi.setupMfa());
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not set up two-factor authentication'));
    } finally {
      setSaving(false);
    }
  }

  async function handleEnableMfa() {
    setSaving(true);
    setErrorMessage(null);
    try {
      await mobileApi.enableMfa(mfaCode);
      setMfaSetup(null);
      setMfaCode('');
      setNotice('Two-factor authentication enabled.');
      await loadAccount();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not enable two-factor authentication'));
    } finally {
      setSaving(false);
    }
  }

  async function handleDisableMfa() {
    setSaving(true);
    setErrorMessage(null);
    try {
      await mobileApi.disableMfa(mfaCode);
      setMfaCode('');
      setNotice('Two-factor authentication disabled.');
      await loadAccount();
    } catch (error) {
      setErrorMessage(extractMobileError(error, 'Could not disable two-factor authentication'));
    } finally {
      setSaving(false);
    }
  }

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
          <MobileLogo inverted={false} showTagline={false} />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Link
              href="/account/profile"
              style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}
            >
              {translate('en', 'profile')}
            </Link>
            <Link
              href="/"
              style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}
            >
              {translate('en', 'home')}
            </Link>
          </View>
        </View>

        <Text style={{ fontSize: 22, fontWeight: '700', color: theme.text }}>
          {translate('en', 'accountSecurity')}
        </Text>

        {notice ? (
          <Text style={{ color: theme.primary, fontSize: 13 }}>{notice}</Text>
        ) : null}
        {errorMessage ? (
          <Text style={{ color: theme.error, fontSize: 13 }}>{errorMessage}</Text>
        ) : null}

        {loading ? (
          <MobileSkeleton height={100} />
        ) : !user ? (
          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: radii.lg,
              borderWidth: 1,
              borderColor: theme.border,
              padding: 20,
              gap: 12,
            }}
          >
            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 15 }}>
              Sign in with your customer or seller account.
            </Text>
            <MobileButton
              label={translate('en', 'signIn')}
              onPress={() => router.push('/auth/login')}
            />
            <MobileButton
              label={translate('en', 'signUp')}
              tone="secondary"
              onPress={() => router.push('/auth/register')}
            />
          </View>
        ) : (
          <>
            <View
              style={{
                backgroundColor: theme.surface,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 18,
                gap: 8,
              }}
            >
              <Text style={{ fontSize: 18, fontWeight: '700', color: theme.text }}>
                {user.fullName}
              </Text>
              <Text style={{ fontSize: 13, color: theme.textMuted }}>
                {user.phone ?? user.email} · {user.accountType} · {user.status}
              </Text>
              {user.emailVerified || user.phoneVerified ? (
                <MobileVerifiedBadge label={translate('en', 'verified')} />
              ) : (
                <Link
                  href="/auth/verify"
                  style={{ color: theme.accent, fontWeight: '700', fontSize: 13 }}
                >
                  {translate('en', 'verifyAccount')} →
                </Link>
              )}
              {access ? (
                <Text style={{ fontSize: 12, color: theme.primary, fontWeight: '600' }}>
                  Roles: {access.roles.join(', ')} ({access.permissions.length} permissions)
                </Text>
              ) : null}
            </View>

            <View
              style={{
                backgroundColor: theme.surface,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 18,
                gap: 12,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>
                Two-factor authentication · {user.mfaEnabled ? 'Enabled' : 'Disabled'}
              </Text>
              {!user.mfaEnabled && !mfaSetup ? (
                <MobileButton
                  label="Set up two-factor authentication"
                  onPress={() => {
                    void handleSetupMfa();
                  }}
                  disabled={saving}
                />
              ) : null}
              {mfaSetup ? (
                <>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    Add this secret to your authenticator: {mfaSetup.secret}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    Backup codes: {mfaSetup.backupCodes.join(' · ')}
                  </Text>
                  <MobileTextField
                    label={translate('en', 'authenticatorCode')}
                    value={mfaCode}
                    onChangeText={setMfaCode}
                    keyboardType="number-pad"
                  />
                  <MobileButton
                    label="Verify and enable"
                    onPress={() => {
                      void handleEnableMfa();
                    }}
                    disabled={saving}
                  />
                </>
              ) : null}
              {user.mfaEnabled ? (
                <>
                  <MobileTextField
                    label={translate('en', 'authenticatorCode')}
                    value={mfaCode}
                    onChangeText={setMfaCode}
                    keyboardType="number-pad"
                  />
                  <MobileButton
                    label="Disable two-factor authentication"
                    tone="danger"
                    onPress={() => {
                      void handleDisableMfa();
                    }}
                    disabled={saving}
                  />
                </>
              ) : null}
            </View>

            <View
              style={{
                backgroundColor: theme.surface,
                borderRadius: radii.lg,
                borderWidth: 1,
                borderColor: theme.border,
                padding: 18,
                gap: 12,
              }}
            >
              <Text style={{ fontSize: 16, fontWeight: '700', color: theme.text }}>
                {translate('en', 'activeSessions')} ({sessions.length})
              </Text>
              {sessions.length > 1 ? (
                <MobileButton
                  label={translate('en', 'revokeOtherSessions')}
                  tone="secondary"
                  onPress={() => {
                    void handleRevokeOthers();
                  }}
                />
              ) : null}
              {sessions.map((session) => (
                <View
                  key={session.id}
                  style={{
                    padding: 12,
                    borderRadius: radii.md,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: session.isCurrent ? theme.softMint : theme.surface,
                    gap: 6,
                  }}
                >
                  <Text style={{ fontWeight: '700', color: theme.text, fontSize: 13 }}>
                    {session.deviceName || session.clientApp || 'Mobile device'}{' '}
                    {session.isCurrent ? `(${translate('en', 'currentDevice')})` : ''}
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {new Date(session.createdAt).toLocaleString()}
                  </Text>
                  {!session.isCurrent ? (
                    <MobileButton
                      label={translate('en', 'revokeSession')}
                      tone="danger"
                      onPress={() => {
                        void handleRevokeSession(session.id);
                      }}
                    />
                  ) : null}
                </View>
              ))}
            </View>

            <MobileButton
              label={translate('en', 'signOut')}
              tone="danger"
              onPress={() => {
                void handleLogout();
              }}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
