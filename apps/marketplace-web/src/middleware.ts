import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED_PREFIXES = ['/seller', '/account', '/orders', '/cart', '/checkout', '/wishlist'];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Edge route guard for authenticated marketplace routes.
 *
 * The API stores a short-lived HttpOnly `dukaamo_access_token` cookie on `/`
 * and a 7-day `dukaamo_csrf` cookie on `/` (while the HttpOnly refresh token is
 * scoped to `/api/v1/auth`). If neither cookie exists, no session can possibly
 * exist, so we redirect immediately to `/auth/login` before any dashboard HTML
 * is rendered or sent. Client pages still verify the session cryptographically
 * against `/api/v1/auth/me` and `/api/v1/rbac/me` inside `useRequireAuth()`.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (!isProtectedPath(pathname)) {
    return NextResponse.next();
  }

  const accessCookie = request.cookies.get('dukaamo_access_token')?.value;
  const csrfCookie = request.cookies.get('dukaamo_csrf')?.value;

  if (!accessCookie && !csrfCookie) {
    const loginUrl = new URL('/auth/login', request.url);
    const nextPath = `${pathname}${search}`;
    loginUrl.searchParams.set('next', nextPath);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/seller/:path*',
    '/account/:path*',
    '/orders/:path*',
    '/cart',
    '/checkout',
    '/wishlist',
  ],
};
