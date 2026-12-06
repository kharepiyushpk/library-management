import { trackerFor } from '../../apps/api/src/common/guards/client-ip-throttler.guard.js';
import { clientIpFrom, internalHeaders } from '../../apps/web/src/lib/client-ip.js';

const KEY = 'k'.repeat(40);

describe('Sprint 1 (deploy) · API rate-limit tracker', () => {
  const req = (headers: Record<string, string>) => ({ ip: '10.0.0.5', headers });

  it('uses x-client-ip when the internal key matches', () => {
    expect(trackerFor(req({ 'x-internal-key': KEY, 'x-client-ip': '49.36.1.2' }), KEY)).toBe(
      '49.36.1.2',
    );
  });

  it('ignores x-client-ip with a wrong or missing key', () => {
    expect(trackerFor(req({ 'x-internal-key': 'wrong', 'x-client-ip': '1.1.1.1' }), KEY)).toBe(
      '10.0.0.5',
    );
    expect(trackerFor(req({ 'x-client-ip': '1.1.1.1' }), KEY)).toBe('10.0.0.5');
  });

  it('ignores x-client-ip when no internal key is configured', () => {
    expect(trackerFor(req({ 'x-internal-key': KEY, 'x-client-ip': '1.1.1.1' }), undefined)).toBe(
      '10.0.0.5',
    );
  });
});

describe('Sprint 1 (deploy) · web client IP', () => {
  it('takes the last X-Forwarded-For entry (the one the load balancer added)', () => {
    const headers = new Headers({ 'x-forwarded-for': '6.6.6.6, 49.36.1.2' });
    expect(clientIpFrom(headers)).toBe('49.36.1.2');
  });

  it('falls back to X-Real-IP, then undefined', () => {
    expect(clientIpFrom(new Headers({ 'x-real-ip': '49.36.1.3' }))).toBe('49.36.1.3');
    expect(clientIpFrom(new Headers())).toBeUndefined();
  });

  it('sends the internal headers only when a key and an IP exist', () => {
    const before = process.env.INTERNAL_API_KEY;
    process.env.INTERNAL_API_KEY = KEY;
    expect(internalHeaders('49.36.1.2')).toEqual({
      'x-internal-key': KEY,
      'x-client-ip': '49.36.1.2',
    });
    expect(internalHeaders(undefined)).toEqual({});
    delete process.env.INTERNAL_API_KEY;
    expect(internalHeaders('49.36.1.2')).toEqual({});
    process.env.INTERNAL_API_KEY = before;
  });
});
