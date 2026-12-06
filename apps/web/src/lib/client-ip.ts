/** Header names agreed with the API (apps/api/src/common/guards/client-ip-throttler.guard.ts). */
export const INTERNAL_KEY_HEADER = 'x-internal-key';
export const CLIENT_IP_HEADER = 'x-client-ip';

/**
 * The user's IP as seen by the load balancer in front of the web app: the last X-Forwarded-For
 * entry (earlier entries can be forged by the client), else X-Real-IP.
 */
export function clientIpFrom(headers: Headers): string | undefined {
  const forwarded = headers.get('x-forwarded-for');
  const last = forwarded
    ?.split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .at(-1);
  return last || headers.get('x-real-ip') || undefined;
}

/** Headers that let the API rate-limit by the user's IP instead of the web server's. */
export function internalHeaders(clientIp: string | undefined): Record<string, string> {
  const key = process.env.INTERNAL_API_KEY;
  if (!key || !clientIp) return {};
  return { [INTERNAL_KEY_HEADER]: key, [CLIENT_IP_HEADER]: clientIp };
}
