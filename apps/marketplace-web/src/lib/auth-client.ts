'use client';

import { createApiClient, DukaamoApiError, readBrowserCookie } from '@dukaamo/api-client';

export function resolveApiOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
  return configured.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
}

const apiOrigin = resolveApiOrigin();
const refreshApi = createApiClient(apiOrigin, {
  useCookies: true,
  getCsrfToken: () => readBrowserCookie('dukaamo_csrf'),
});
const publicAuthPaths = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/verification/request',
  '/auth/verification/verify',
  '/auth/password/forgot',
  '/auth/password/reset',
]);
let refreshPromise: Promise<boolean> | null = null;

function refreshBrowserSession(path: string): Promise<boolean> {
  if (publicAuthPaths.has(path)) return Promise.resolve(false);
  // Skip pointless /auth/refresh round-trips when the browser has no session cookie at all.
  if (!readBrowserCookie('dukaamo_csrf')) return Promise.resolve(false);
  if (!refreshPromise) {
    refreshPromise = refreshApi
      .refresh()
      .then(() => true)
      .catch((error: unknown) => {
        if (error instanceof DukaamoApiError && error.status === 401) return false;
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export const marketplaceApi = createApiClient(apiOrigin, {
  useCookies: true,
  getCsrfToken: () => readBrowserCookie('dukaamo_csrf'),
  onUnauthorized: refreshBrowserSession,
});

export function extractErrorMessage(error: unknown, fallback = 'Request failed'): string {
  if (error instanceof DukaamoApiError) {
    if (Array.isArray(error.details) && error.details.length > 0) {
      return `${error.message}: ${error.details.join(', ')}`;
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}
