import { API_URL } from '@/lib/auth-cookies';
import { clientIpFrom, internalHeaders } from '@/lib/client-ip';
import { getAccessToken } from '@/lib/session';

/**
 * Student photos and ID proofs are private: the browser asks this route (same origin, signed-in
 * cookie) and it passes the request to the API with the user's token. Uploads come here too, since
 * server actions cap request bodies at 1 MB.
 */
const KINDS = new Set(['photo', 'id-proof']);
const PASS_HEADERS = [
  'content-type',
  'content-length',
  'content-disposition',
  'etag',
  'last-modified',
  'cache-control',
  'x-content-type-options',
];

async function forward(
  request: Request,
  ctx: RouteContext<'/files/students/[studentId]/[kind]'>,
  init: RequestInit,
) {
  const { studentId, kind } = await ctx.params;
  if (!KINDS.has(kind) || !/^[0-9a-f-]{36}$/i.test(studentId))
    return Response.json({ message: 'Not found' }, { status: 404 });
  const token = await getAccessToken();
  if (!token) return Response.json({ message: 'Sign in again' }, { status: 401 });

  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/students/${studentId}/${kind}`, {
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

export async function GET(
  request: Request,
  ctx: RouteContext<'/files/students/[studentId]/[kind]'>,
) {
  const ifNoneMatch = request.headers.get('if-none-match');
  return forward(request, ctx, { headers: ifNoneMatch ? { 'If-None-Match': ifNoneMatch } : {} });
}

/** Upload: multipart form with one "file" field. Only from this site's own pages. */
export async function POST(
  request: Request,
  ctx: RouteContext<'/files/students/[studentId]/[kind]'>,
) {
  // Behind Render's proxy request.url carries the internal host, so compare with the Host header.
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host || URL.parse(origin)?.host !== host) {
    return Response.json({ message: 'Upload from the app' }, { status: 403 });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ message: 'Attach a file' }, { status: 400 });
  }
  return forward(request, ctx, { method: 'PUT', body: form });
}
