'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { DukaamoApiError } from '@dukaamo/api-client';
import type { AccessControlSummary, AuthUser } from '@dukaamo/types';
import { adminApi, extractAdminError } from './admin-auth-client';

export type AdminAuthState = {
  loading: boolean;
  user: AuthUser | null;
  access: AccessControlSummary | null;
  authError: string | null;
  signOut: () => Promise<void>;
  refreshAuth: () => Promise<void>;
};

let cachedAdminAccess: { user: AuthUser; access: AccessControlSummary; at: number } | null = null;
const CACHE_TTL_MS = 20_000;

export function clearAdminAuthCache(): void {
  cachedAdminAccess = null;
}

/**
 * Shared Admin Portal auth hook.
 * Strictly separates session verification from console data fetching so a
 * downstream API error (e.g., 500 or timeout) NEVER logs out the admin or
 * displays a false "Admin Sign-In Required" message.
 */
export function useAdminAuth(): AdminAuthState {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [access, setAccess] = useState<AccessControlSummary | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const verify = useCallback(
    async (force = false) => {
      if (!force && cachedAdminAccess && Date.now() - cachedAdminAccess.at < CACHE_TTL_MS) {
        setUser(cachedAdminAccess.user);
        setAccess(cachedAdminAccess.access);
        setLoading(false);
        return;
      }

      setLoading(true);
      setAuthError(null);
      try {
        const [meRes, accessRes] = await Promise.all([adminApi.me(), adminApi.getMyAccess()]);
        if (meRes.user.accountType !== 'ADMIN' || !accessRes.canAccessAdminPortal) {
          cachedAdminAccess = null;
          setUser(null);
          setAccess(null);
          router.replace('/login');
          return;
        }
        cachedAdminAccess = { user: meRes.user, access: accessRes, at: Date.now() };
        setUser(meRes.user);
        setAccess(accessRes);
      } catch (err) {
        if (err instanceof DukaamoApiError && (err.status === 401 || err.status === 403)) {
          cachedAdminAccess = null;
          setUser(null);
          setAccess(null);
          router.replace('/login');
          return;
        }
        // Transient network/server error: keep user visible error instead of false logout
        setAuthError(extractAdminError(err, 'Unable to verify admin session'));
      } finally {
        setLoading(false);
      }
    },
    [router],
  );

  useEffect(() => {
    void verify();
  }, [verify]);

  const signOut = useCallback(async () => {
    await adminApi.logout().catch(() => undefined);
    cachedAdminAccess = null;
    setUser(null);
    setAccess(null);
    router.replace('/login');
  }, [router]);

  return {
    loading,
    user,
    access,
    authError,
    signOut,
    refreshAuth: () => verify(true),
  };
}
