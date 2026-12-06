import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { AuthTokens, MeResponse } from '@libms/shared';
import { ApiError, apiFetch } from './api';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  REFRESH_MAX_AGE,
  accessMaxAge,
  cookieOptions,
} from './auth-cookies';

/** Server actions only: stores the API tokens in httpOnly cookies. */
export async function setAuthCookies(tokens: AuthTokens): Promise<void> {
  const store = await cookies();
  store.set(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieOptions,
    maxAge: accessMaxAge(tokens.expiresIn),
  });
  store.set(REFRESH_COOKIE, tokens.refreshToken, { ...cookieOptions, maxAge: REFRESH_MAX_AGE });
}

export async function clearAuthCookies(): Promise<void> {
  const store = await cookies();
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
}

export async function getAccessToken(): Promise<string | undefined> {
  return (await cookies()).get(ACCESS_COOKIE)?.value;
}

export async function getRefreshToken(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH_COOKIE)?.value;
}

/** The signed-in user and library, or null. Called once per request (React cache). */
export const getSession = cache(async (): Promise<(MeResponse & { token: string }) | null> => {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    return { ...(await apiFetch<MeResponse>('/auth/me', { token })), token };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

/** For protected pages: the session, or off to sign-out (clears stale cookies) and login. */
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect('/auth/signout');
  return session;
}
