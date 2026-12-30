import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import {
  createApiClient,
  DukaamoApiError,
  resolveMobileApiOrigin as resolveApiOrigin,
} from '@dukaamo/api-client';

const ACCESS_TOKEN_KEY = 'dukaamo_mobile_access_token';
const REFRESH_TOKEN_KEY = 'dukaamo_mobile_refresh_token';

const memoryStore = new Map<string, string>();

async function readSecret(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return memoryStore.get(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

async function writeSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteSecret(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    memoryStore.delete(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function saveMobileTokens(accessToken: string, refreshToken: string): Promise<void> {
  await Promise.all([
    writeSecret(ACCESS_TOKEN_KEY, accessToken),
    writeSecret(REFRESH_TOKEN_KEY, refreshToken),
  ]);
}

export async function getStoredAccessToken(): Promise<string | null> {
  return readSecret(ACCESS_TOKEN_KEY);
}

export async function getStoredRefreshToken(): Promise<string | null> {
  return readSecret(REFRESH_TOKEN_KEY);
}

export async function clearMobileTokens(): Promise<void> {
  await Promise.all([deleteSecret(ACCESS_TOKEN_KEY), deleteSecret(REFRESH_TOKEN_KEY)]);
}

export function resolveMobileApiOrigin(): string {
  return resolveApiOrigin(
    process.env.EXPO_PUBLIC_API_URL,
    Constants.expoConfig?.hostUri,
    Platform.OS,
  );
}

const mobileApiOrigin = resolveMobileApiOrigin();
const sessionRefreshApi = createApiClient(mobileApiOrigin);
let mobileRefreshPromise: Promise<boolean> | null = null;

async function refreshMobileSession(): Promise<boolean> {
  const refreshToken = await getStoredRefreshToken();
  if (!refreshToken) return false;

  try {
    const response = await sessionRefreshApi.refresh(refreshToken);
    await saveMobileTokens(response.accessToken, response.refreshToken);
    return true;
  } catch (error) {
    if (error instanceof DukaamoApiError && error.status === 401) {
      await clearMobileTokens();
      return false;
    }
    throw error;
  }
}

function refreshMobileSessionOnce(): Promise<boolean> {
  if (!mobileRefreshPromise) {
    mobileRefreshPromise = refreshMobileSession().finally(() => {
      mobileRefreshPromise = null;
    });
  }
  return mobileRefreshPromise;
}

const publicAuthPaths = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/admin/login',
  '/auth/admin/mfa/verify',
  '/auth/refresh',
  '/auth/verification/request',
  '/auth/verification/verify',
  '/auth/password/forgot',
  '/auth/password/reset',
]);

export const mobileApi = createApiClient(mobileApiOrigin, {
  getAccessToken: getStoredAccessToken,
  onUnauthorized: (path) => (publicAuthPaths.has(path) ? false : refreshMobileSessionOnce()),
});

export function extractMobileError(error: unknown, fallback = 'Request failed'): string {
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
