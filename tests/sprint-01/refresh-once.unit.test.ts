import { refreshOnce } from '../../apps/web/src/lib/refresh-once.js';

// The web server must never send one refresh token to the API twice:
// the API would treat it as stolen and sign the user out everywhere.
describe('Sprint 1 · web refreshOnce', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shares one API call between concurrent refreshes of the same token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ accessToken: 'a2', expiresIn: 900, refreshToken: 'r2' }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all([1, 2, 3, 4, 5].map(() => refreshOnce('token-concurrent')));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(new Set(results.map((r) => r?.refreshToken))).toEqual(new Set(['r2']));
  });

  it('returns null when the API refuses the token', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    expect(await refreshOnce('token-refused')).toBeNull();
  });

  it('returns null when the API is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    expect(await refreshOnce('token-offline')).toBeNull();
  });
});
