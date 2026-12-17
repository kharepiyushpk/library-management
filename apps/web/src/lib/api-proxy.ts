import 'server-only';
import { API_URL } from './auth-cookies';
import { clientIpFrom, internalHeaders } from './client-ip';
import { getAccessToken } from './session';

const PASS_HEADERS = ['content-type', 'content-length', 'content-disposition', 'cache-control'];

/**
 * For route handlers that pass a file through (Excel downloads, the Excel upload): calls the API
 * with the signed-in user's token and streams the answer back unchanged.
 */
export async function forwardToApi(
  request: Request,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const token = await getAccessToken();
  if (!token) return Response.json({ message: 'Sign in again' }, { status: 401 });
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${token}`,
        ...internalHeaders(clientIpFrom(request.headers)),
      },
    });
  } catch {
    return Response.json(
      { message: 'Server is not reachable. Please try again.' },
      { status: 503 },
    );
  }
  const headers = new Headers();
  for (const name of PASS_HEADERS) {
    const value = res.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(res.body, { status: res.status, headers });
}

/** Uploads only from this site's own pages (behind Render's proxy, compare with the Host header). */
export function fromOwnSite(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  return Boolean(origin && host && URL.parse(origin)?.host === host);
}
