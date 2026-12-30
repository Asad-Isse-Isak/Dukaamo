import { useCallback, useEffect, useState } from 'react';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { DukaamoApiError } from '@dukaamo/api-client';
import type { AuthSessionSummary, AuthUser } from '@dukaamo/types';
import { radii } from '@dukaamo/design-tokens';
import { isLocale, translate, type Locale } from '@dukaamo/shared';
import {
  MobileButton,
  MobileLogo,
  MobileMenuItem,
  MobileSkeleton,
  MobileSwitch,
  MobileToast,
  useMobileToast,
} from '../../components/ui';
import {
  clearMobileTokens,
  extractMobileError,
  getStoredRefreshToken,
  mobileApi,
} from '../../lib/auth-client';
import { useTheme } from '../../lib/theme';

export default function MobileSettingsScreen() {
  const router = useRouter();
  const { theme, isDark, setMode } = useTheme();
  const { message: toastMessage, tone: toastTone, show: showToast, clear: clearToast } = useMobileToast();

  const [locale, setLocale] = useState<Locale>('en');
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessions, setSessions] = useState<AuthSessionSummary[]>([]);
  const [savingLocale, setSavingLocale] = useState(false);

  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [profileRes, sessionList] = await Promise.all([
        mobileApi.getProfile(),
        mobileApi.listSessions().catch(() => [] as AuthSessionSummary[]),
      ]);
      setUser(profileRes.user);
      if (isLocale(profileRes.preferences.preferredLocale)) {
        setLocale(profileRes.preferences.preferredLocale);
      }
      setSessions(sessionList);
    } catch (error) {
      setUser(null);
      if (!(error instanceof DukaamoApiError && error.status === 401)) {
        showToast(extractMobileError(error, 'Could not load settings'), 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleLanguage(next: Locale) {
    if (next === locale) return;
    setLocale(next);
    setSavingLocale(true);
    try {
      await mobileApi.updateProfile({ locale: next });
      showToast(next === 'so' ? 'Luqadda waa la bedelay.' : 'Language updated.', 'success');
    } catch (error) {
      showToast(extractMobileError(error, 'Could not update language'), 'error');
    } finally {
      setSavingLocale(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    try {
      await mobileApi.revokeSession(sessionId);
      showToast('Session revoked.', 'success');
      await loadData();
    } catch (error) {
      showToast(extractMobileError(error, 'Could not revoke session'), 'error');
    }
  }

  async function handleRevokeOthers() {
    try {
      const result = await mobileApi.revokeOtherSessions();
      showToast(`Signed out ${result.revokedCount} other session(s).`, 'success');
      await loadData();
    } catch (error) {
      showToast(extractMobileError(error, 'Could not revoke other sessions'), 'error');
    }
  }

  async function handleLogout() {
    const refreshToken = await getStoredRefreshToken();
    await mobileApi.logout(refreshToken ?? undefined).catch(() => undefined);
    await clearMobileTokens();
    router.replace('/auth/login');
  }

  const card = {
    backgroundColor: theme.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: theme.border,
    overflow: 'hidden' as const,
  };
  const sectionLabel = {
    fontSize: 12,
    fontWeight: '700' as const,
    color: theme.textMuted,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.6,
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 8,
          }}
        >
          <MobileLogo inverted={isDark} showTagline={false} />
          <Link
            href="/account/profile"
            style={{ color: theme.primary, fontWeight: '700', fontSize: 13 }}
          >
            {t('profile')}
          </Link>
        </View>

        <Text style={{ fontSize: 22, fontWeight: '700', color: theme.text }}>{t('settings')}</Text>

        {toastMessage ? (
          <MobileToast message={toastMessage} tone={toastTone} onClose={clearToast} />
        ) : null}

        {loading ? (
          <MobileSkeleton height={140} />
        ) : !user ? (
          <View style={{ ...card, padding: 20, gap: 12 }}>
            <Text style={{ color: theme.text, fontWeight: '600', fontSize: 15 }}>
              Sign in to manage your language, appearance and active sessions.
            </Text>
            <MobileButton label={t('signIn')} onPress={() => router.push('/auth/login')} />
            <MobileButton
              label={t('signUp')}
              tone="secondary"
              onPress={() => router.push('/auth/register')}
            />
          </View>
        ) : (
          <>
            <View style={{ ...card, padding: 16, gap: 4 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: theme.text }}>
                {user.fullName}
              </Text>
              <Text style={{ fontSize: 13, color: theme.textMuted }}>
                {user.phone ?? user.email} · {user.accountType}
              </Text>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={sectionLabel}>Preferences</Text>
              <View style={card}>
                <View style={{ padding: 16, gap: 10 }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>
                    {t('language')}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    {(['en', 'so'] as const).map((lang) => {
                      const active = locale === lang;
                      return (
                        <Pressable
                          key={lang}
                          disabled={savingLocale}
                          onPress={() => {
                            void handleLanguage(lang);
                          }}
                          style={{
                            flex: 1,
                            paddingVertical: 12,
                            borderRadius: radii.md,
                            borderWidth: active ? 2 : 1,
                            borderColor: active ? theme.primary : theme.border,
                            backgroundColor: active ? theme.softMint : theme.surface,
                            alignItems: 'center',
                          }}
                        >
                          <Text
                            style={{
                              color: active ? theme.primary : theme.textMuted,
                              fontWeight: '700',
                              fontSize: 13,
                            }}
                          >
                            {lang === 'en' ? 'English (EN)' : 'Af-Soomaali (SO)'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
                <View style={{ height: 1, backgroundColor: theme.border }} />
                <View
                  style={{
                    padding: 16,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: theme.text }}>
                      Appearance
                    </Text>
                    <Text style={{ fontSize: 12, color: theme.textMuted }}>
                      {isDark ? 'Dark mode' : 'Light mode'}
                    </Text>
                  </View>
                  <MobileSwitch
                    value={isDark}
                    onValueChange={(next) => setMode(next ? 'dark' : 'light')}
                    label="Dark mode"
                  />
                </View>
                <View style={{ height: 1, backgroundColor: theme.border }} />
                <View style={{ flexDirection: 'row', gap: 10, padding: 16 }}>
                  {(['light', 'dark'] as const).map((mode) => {
                    const active = (mode === 'dark') === isDark;
                    return (
                      <Pressable
                        key={mode}
                        onPress={() => setMode(mode)}
                        style={{
                          flex: 1,
                          paddingVertical: 12,
                          borderRadius: radii.md,
                          borderWidth: active ? 2 : 1,
                          borderColor: active ? theme.primary : theme.border,
                          backgroundColor: active ? theme.softMint : theme.surface,
                          flexDirection: 'row',
                          gap: 8,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons
                          name={mode === 'dark' ? 'moon-outline' : 'sunny-outline'}
                          size={16}
                          color={active ? theme.primary : theme.textMuted}
                        />
                        <Text
                          style={{
                            color: active ? theme.primary : theme.textMuted,
                            fontWeight: '700',
                            fontSize: 13,
                          }}
                        >
                          {mode === 'dark' ? 'Dark' : 'Light'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={sectionLabel}>{t('activeSessions')}</Text>
              <View style={{ ...card, padding: 16, gap: 12 }}>
                {sessions.length === 0 ? (
                  <Text style={{ fontSize: 13, color: theme.textMuted }}>
                    No other active sessions.
                  </Text>
                ) : (
                  sessions.map((session) => (
                    <View
                      key={session.id}
                      style={{
                        padding: 12,
                        borderRadius: radii.md,
                        borderWidth: 1,
                        borderColor: session.isCurrent ? theme.primary : theme.border,
                        backgroundColor: session.isCurrent ? theme.softMint : theme.surface,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Ionicons name="phone-portrait-outline" size={16} color={theme.primary} />
                        <Text
                          style={{ fontWeight: '700', color: theme.text, fontSize: 13, flex: 1 }}
                          numberOfLines={1}
                        >
                          {session.deviceName || session.clientApp || 'Mobile device'}
                        </Text>
                        {session.isCurrent ? (
                          <Text
                            style={{ color: theme.primary, fontSize: 11, fontWeight: '700' }}
                          >
                            {t('currentDevice')}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {new Date(session.createdAt).toLocaleString()}
                      </Text>
                      {!session.isCurrent ? (
                        <MobileButton
                          label={t('revokeSession')}
                          tone="danger"
                          onPress={() => {
                            void handleRevokeSession(session.id);
                          }}
                        />
                      ) : null}
                    </View>
                  ))
                )}
                {sessions.length > 1 ? (
                  <MobileButton
                    label={t('revokeOtherSessions')}
                    tone="secondary"
                    onPress={() => {
                      void handleRevokeOthers();
                    }}
                  />
                ) : null}
              </View>
            </View>

            <View style={{ gap: 8 }}>
              <Text style={sectionLabel}>Account</Text>
              <View style={card}>
                <MobileMenuItem
                  icon="shield-checkmark-outline"
                  label={t('accountSecurity')}
                  onPress={() => router.push('/account/security')}
                />
                <MobileMenuItem
                  icon="receipt-outline"
                  label={t('orders')}
                  onPress={() => router.push('/orders')}
                />
                <MobileMenuItem
                  icon="heart-outline"
                  label={t('wishlist')}
                  onPress={() => router.push('/wishlist')}
                />
                <MobileMenuItem
                  icon="help-circle-outline"
                  label={t('support')}
                  onPress={() => router.push('/')}
                  isLast
                />
              </View>
            </View>

            <View style={card}>
              <MobileMenuItem
                icon="log-out-outline"
                label={t('signOut')}
                tone="danger"
                isLast
                onPress={() => {
                  void handleLogout();
                }}
              />
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
