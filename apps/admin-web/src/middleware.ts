import { NextResponse, type NextRequest } from 'next/server';

const PUBLIC_PATHS = new Set(['/login']);

function readJwtClaim(token: string): { portal?: string; exp?: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = JSON.parse(atob(padded)) as { portal?: string; exp?: number };
    return decoded;
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const accessCookie = request.cookies.get('dukaamo_access_token')?.value;
  if (!accessCookie) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  // Reject non-admin tokens (e.g. a marketplace session sharing localhost cookies)
  // before rendering any admin dashboard shell. Full cryptographic verification
  // is still enforced server-side by the NestJS API.
  const payload = readJwtClaim(accessCookie);
  const expired = typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now();
  if (!payload || payload.portal !== 'admin' || expired) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
