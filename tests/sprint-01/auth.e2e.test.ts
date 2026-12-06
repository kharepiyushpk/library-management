import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { AuthResponse, AuthTokens, MeResponse } from '@libms/shared';
import { createTestApp } from '../helpers/app.js';
import { bearer, PASSWORD, signupOwner, uniqueEmail, uniquePhone } from '../helpers/fixtures.js';

describe('Sprint 1 · signup, login and tokens (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('signup creates a library and an OWNER login, and returns tokens', async () => {
    const owner = await signupOwner(app, 'Gyan Library');
    expect(owner.user.role).toBe('OWNER');
    expect(owner.library).toMatchObject({ name: 'Gyan Library', status: 'TRIAL' });
    expect(owner.user.libraryId).toBe(owner.library.id);
    expect(owner.tokens.accessToken).toBeTruthy();
    expect(owner.tokens.refreshToken).toBeTruthy();
  });

  it('signup with a phone number only stores it as +91…', async () => {
    const phone = uniquePhone();
    const res = await http()
      .post('/api/auth/signup')
      .send({ libraryName: 'Phone Library', ownerName: 'Owner', phone, password: PASSWORD })
      .expect(201);
    expect((res.body as AuthResponse).user.phone).toBe(`+91${phone}`);

    // Log in with the same number written differently.
    await http()
      .post('/api/auth/login')
      .send({ identifier: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`, password: PASSWORD })
      .expect(200);
  });

  it('refuses a duplicate email with 409', async () => {
    const owner = await signupOwner(app);
    const res = await http()
      .post('/api/auth/signup')
      .send({ libraryName: 'Other', ownerName: 'Other', email: owner.email, password: PASSWORD })
      .expect(409);
    expect(res.body.message).toMatch(/email/i);
  });

  it('rejects invalid signup input with 400', async () => {
    await http()
      .post('/api/auth/signup')
      .send({ libraryName: 'X', ownerName: 'Owner', password: 'short' })
      .expect(400);
  });

  it('logs in with email (any case) and refuses a wrong password', async () => {
    const owner = await signupOwner(app);
    await http()
      .post('/api/auth/login')
      .send({ identifier: owner.email.toUpperCase(), password: PASSWORD })
      .expect(200);
    await http()
      .post('/api/auth/login')
      .send({ identifier: owner.email, password: 'Wrong@1234' })
      .expect(401);
    await http()
      .post('/api/auth/login')
      .send({ identifier: uniqueEmail('nobody'), password: PASSWORD })
      .expect(401);
  });

  it('GET /auth/me needs a valid access token', async () => {
    const owner = await signupOwner(app, 'Me Library');
    await http().get('/api/auth/me').expect(401);
    await http().get('/api/auth/me').set(bearer('not-a-token')).expect(401);
    const res = await http().get('/api/auth/me').set(bearer(owner.tokens.accessToken)).expect(200);
    const me = res.body as MeResponse;
    expect(me.user.id).toBe(owner.user.id);
    expect(me.library.name).toBe('Me Library');
  });

  it('refresh rotates the token; reusing an old one revokes the whole sign-in', async () => {
    const owner = await signupOwner(app);
    const first = owner.tokens.refreshToken;

    const rotated = await http()
      .post('/api/auth/refresh')
      .send({ refreshToken: first })
      .expect(200);
    const second = (rotated.body as AuthTokens).refreshToken;
    expect(second).not.toBe(first);

    // Reusing the first token looks like theft: refused, and the family is revoked.
    await http().post('/api/auth/refresh').send({ refreshToken: first }).expect(401);
    await http().post('/api/auth/refresh').send({ refreshToken: second }).expect(401);
  });

  it('logout revokes the refresh token', async () => {
    const owner = await signupOwner(app);
    await http()
      .post('/api/auth/logout')
      .send({ refreshToken: owner.tokens.refreshToken })
      .expect(204);
    await http()
      .post('/api/auth/refresh')
      .send({ refreshToken: owner.tokens.refreshToken })
      .expect(401);
  });

  it('change password: old password stops working and other devices are signed out', async () => {
    const owner = await signupOwner(app);
    const otherDevice = await http()
      .post('/api/auth/login')
      .send({ identifier: owner.email, password: PASSWORD })
      .expect(200);

    await http()
      .post('/api/auth/change-password')
      .set(bearer(owner.tokens.accessToken))
      .send({ currentPassword: 'Wrong@1234', newPassword: 'NewSecret@1234' })
      .expect(401);

    const changed = await http()
      .post('/api/auth/change-password')
      .set(bearer(owner.tokens.accessToken))
      .send({ currentPassword: PASSWORD, newPassword: 'NewSecret@1234' })
      .expect(200);
    expect((changed.body as AuthTokens).refreshToken).toBeTruthy();

    const otherRefresh = (otherDevice.body as AuthResponse).tokens.refreshToken;
    await http().post('/api/auth/refresh').send({ refreshToken: otherRefresh }).expect(401);
    await http()
      .post('/api/auth/login')
      .send({ identifier: owner.email, password: PASSWORD })
      .expect(401);
    await http()
      .post('/api/auth/login')
      .send({ identifier: owner.email, password: 'NewSecret@1234' })
      .expect(200);
  });
});
