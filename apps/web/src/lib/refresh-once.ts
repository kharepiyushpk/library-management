import type { AuthTokens } from '@libms/shared';
import { API_URL } from './auth-cookies';
import { internalHeaders } from './client-ip';

/**
 * The API treats a refresh token presented twice as stolen and signs the user out everywhere.
 * Several requests from one browser can arrive with the same expired access token at once
 * (parallel requests, or Next.js rendering a request twice in dev), so every refresh of one
 * token within REUSE_MS shares a single API call and gets the same new tokens.
 *
 * Per server process. Running several web instances needs a shared store (e.g. Redis) instead.
 */
const REUSE_MS = 15_000;
const recent = new Map<string, { at: number; result: Promise<AuthTokens | null> }>();

export function refreshOnce(refreshToken: string, clientIp?: string): Promise<AuthTokens | null> {
  const now = Date.now();
  for (const [token, entry] of recent) {
    if (now - entry.at > REUSE_MS) recent.delete(token);
  }
  const existing = recent.get(refreshToken);
  if (existing) return existing.result;

  const result = callRefresh(refreshToken, clientIp);
  recent.set(refreshToken, { at: now, result });
  return result;
}

async function callRefresh(refreshToken: string, clientIp?: string): Promise<AuthTokens | null> {
  try {
    const res = await fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...internalHeaders(clientIp) },
      body: JSON.stringify({ refreshToken }),
    });
    return res.ok ? ((await res.json()) as AuthTokens) : null;
  } catch {
    return null;
  }
}
