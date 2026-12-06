import type { INestApplication } from '@nestjs/common';
import request from 'supertest';

// Each test file gets fresh modules, so this file can boot the API with a low limit.
process.env.AUTH_RATE_LIMIT = '3';
const { createTestApp } = await import('../helpers/app.js');

describe('Sprint 1 · login rate limit (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 429 after AUTH_RATE_LIMIT login attempts in a minute', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ identifier: 'nobody@test.libms.in', password: 'Wrong@1234' });

    for (let i = 0; i < 3; i++) await attempt().expect(401);
    await attempt().expect(429);
  });
});
