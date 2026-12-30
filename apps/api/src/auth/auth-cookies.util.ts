import type { CookieOptions, Response } from 'express';
import { generateOpaqueToken } from './crypto.util';

export const ACCESS_COOKIE_NAME = 'dukaamo_access_token';
export const REFRESH_COOKIE_NAME = 'dukaamo_refresh_token';
export const CSRF_COOKIE_NAME = 'dukaamo_csrf';

export function setAuthCookies(
  res: Response,
  params: {
    accessToken: string;
    refreshToken: string;
    accessTtlSeconds: number;
    refreshTtlSeconds: number;
    isProduction: boolean;
  },
): void {
  const baseHttpOnly: CookieOptions = {
    httpOnly: true,
    secure: params.isProduction,
    sameSite: 'lax',
    path: '/',
  };

  res.cookie(ACCESS_COOKIE_NAME, params.accessToken, {
    ...baseHttpOnly,
    maxAge: params.accessTtlSeconds * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, params.refreshToken, {
    ...baseHttpOnly,
    path: '/api/v1/auth',
    maxAge: params.refreshTtlSeconds * 1000,
  });

  res.cookie(CSRF_COOKIE_NAME, generateOpaqueToken(24), {
    httpOnly: false,
    secure: params.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: params.refreshTtlSeconds * 1000,
  });
}

export function clearAuthCookies(res: Response, isProduction: boolean): void {
  res.clearCookie(ACCESS_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/api/v1/auth',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  });
}
