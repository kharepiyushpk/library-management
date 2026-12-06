/** Cookie names and options shared by proxy.ts, server actions and route handlers. */
export const ACCESS_COOKIE = 'libms_at';
export const REFRESH_COOKIE = 'libms_rt';

/** Refresh-token cookie lifetime; matches the API's REFRESH_TOKEN_TTL (30 days). */
export const REFRESH_MAX_AGE = 30 * 24 * 60 * 60;

export const API_URL = process.env.API_URL ?? 'http://localhost:4000';

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
};

/** Drop the access cookie 30 s before the token expires, so proxy.ts refreshes it in time. */
export const accessMaxAge = (expiresIn: number) => Math.max(expiresIn - 30, 1);
