'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { DukaamoApiError } from '@dukaamo/api-client';
import type { AccessControlSummary, AuthUser, UserAccountType } from '@dukaamo/types';
import { marketplaceApi } from './auth-client';

export function resolveDashboardHome(accountType: UserAccountType | undefined | null): string {
  if (accountType === 'SELLER') {
    return '/seller';
  }
  return '/account';
}

export function isSafeNextPath(
  candidate: string | null | undefined,
  accountType?: UserAccountType | null,
): string | null {
  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return null;
  }
  // Never bounce users back into auth screens after signing in.
  if (candidate.startsWith('/auth/')) {
    return null;
  }
  // Customers should not be redirected into the protected Seller Center.
  if (accountType === 'CUSTOMER' && (candidate === '/seller' || candidate.startsWith('/seller/'))) {
    return null;
  }
  return candidate;
}

export type RequireAuthState = {
  /** True while the session is still being verified. */
  loading: boolean;
  user: AuthUser | null;
  access: AccessControlSummary | null;
  /**
   * Populated only for non-authentication failures (e.g. transient network
   * errors). A missing/invalid session never reaches this state — it redirects.
   */
  error: string | null;
  /** Sign out the current session and redirect to the login page. */
  signOut: () => Promise<void>;
};

/**
 * Client guard for authenticated marketplace pages.
 *
 * `marketplaceApi` is cookie-based and transparently retries once through the
 * refresh endpoint, so a user with a still-valid 7-day session is never asked
 * to sign in again. Only a genuine 401 (no valid session) redirects to the
 * Login page; any other failure surfaces an inline error instead of wrongly
 * prompting a signed-in user to sign in.
 */
export function useRequireAuth(): RequireAuthState {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<Omit<RequireAuthState, 'signOut'>>({
    loading: true,
    user: null,
    access: null,
    error: null,
  });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [meRes, accessRes] = await Promise.all([
          marketplaceApi.me(),
          marketplaceApi.getMyAccess(),
        ]);
        if (!active) return;
        setState({ loading: false, user: meRes.user, access: accessRes, error: null });
      } catch (error) {
        if (!active) return;
        if (error instanceof DukaamoApiError && error.status === 401) {
          const next = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
          router.replace(`/auth/login${next}`);
          return;
        }
        setState({
          loading: false,
          user: null,
          access: null,
          error: 'We could not verify your session. Please refresh the page and try again.',
        });
      }
    })();
    return () => {
      active = false;
    };
  }, [router, pathname]);

  const signOut = useCallback(async () => {
    await marketplaceApi.logout().catch(() => undefined);
    router.replace('/auth/login');
  }, [router]);

  return { ...state, signOut };
}
