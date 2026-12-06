import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

// Each test file gets fresh modules, so this file can boot the API with its own settings.
const INTERNAL_KEY = 'test-internal-key-'.padEnd(40, 'x');
process.env.AUTH_RATE_LIMIT = '3';
process.env.INTERNAL_API_KEY = INTERNAL_KEY;
const { createTestApp } = await import('../helpers/app.js');

describe('Sprint 1 · login rate limit (e2e)', () => {
  let app: INestApplication;
  const attempt = (headers: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .set(headers)
      .send({ identifier: 'nobody@test.libms.in', password: 'Wrong@1234' });

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 after AUTH_RATE_LIMIT login attempts in a minute', async () => {
    for (let i = 0; i < 3; i++) await attempt().expect(401);
    await attempt().expect(429);
  });

  it('counts each user IP separately when the web server vouches for it', async () => {
    const userA = { 'x-internal-key': INTERNAL_KEY, 'x-client-ip': '49.36.10.1' };
    const userB = { 'x-internal-key': INTERNAL_KEY, 'x-client-ip': '49.36.10.2' };
    for (let i = 0; i < 3; i++) await attempt(userA).expect(401);
    await attempt(userA).expect(429);
    await attempt(userB).expect(401);
  });

  it('does not trust x-client-ip with a wrong key', async () => {
    // Falls back to the connection IP, whose bucket the first test used up.
    await attempt({ 'x-internal-key': 'wrong-key', 'x-client-ip': '49.36.10.3' }).expect(429);
  });
});
