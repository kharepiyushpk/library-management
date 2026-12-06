import { NextResponse, type NextRequest } from 'next/server';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE,
  accessMaxAge,
  cookieOptions,
} from './lib/auth-cookies';
import { clientIpFrom } from './lib/client-ip';
import { refreshOnce } from './lib/refresh-once';

/**
 * Optimistic checks only (cookies, no database):
 * - /dashboard without tokens → /login
 * - /dashboard with an expired access token but a refresh token → refresh it here, then continue
 * - /login or /signup while signed in → /dashboard
 * Pages still verify the session with the API (lib/session.ts).
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;

  if (pathname === '/login' || pathname === '/signup') {
    return access ? NextResponse.redirect(new URL('/dashboard', request.url)) : NextResponse.next();
  }

  if (access) return NextResponse.next();
  if (!refresh) return NextResponse.redirect(new URL('/login', request.url));

  const tokens = await refreshOnce(refresh, clientIpFrom(request.headers));
  if (!tokens) {
    const response = NextResponse.redirect(new URL('/login', request.url));
    response.cookies.delete(ACCESS_COOKIE);
    response.cookies.delete(REFRESH_COOKIE);
    return response;
  }

  // Let this request's page see the new access token, and store both tokens in the browser.
  request.cookies.set(ACCESS_COOKIE, tokens.accessToken);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieOptions,
    maxAge: accessMaxAge(tokens.expiresIn),
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...cookieOptions,
    maxAge: REFRESH_MAX_AGE,
  });
  return response;
}

export const config = {
  matcher: ['/dashboard/:path*', '/files/:path*', '/receipts/:path*', '/login', '/signup'],
};
