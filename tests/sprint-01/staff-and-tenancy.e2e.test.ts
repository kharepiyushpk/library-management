import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { AuthResponse, StaffMember } from '@libms/shared';
import { createTestApp } from '../helpers/app.js';
import { bearer, PASSWORD, signupOwner, uniqueEmail } from '../helpers/fixtures.js';

describe('Sprint 1 · staff logins, roles and tenant isolation (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  async function addStaff(token: string, role: 'MANAGER' | 'STAFF') {
    const email = uniqueEmail(role.toLowerCase());
    const res = await http()
      .post('/api/staff')
      .set(bearer(token))
      .send({ name: `${role} Person`, email, role, password: PASSWORD })
      .expect(201);
    return { member: res.body as StaffMember, email };
  }

  async function login(email: string, password = PASSWORD) {
    const res = await http()
      .post('/api/auth/login')
      .send({ identifier: email, password })
      .expect(200);
    return res.body as AuthResponse;
  }

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('owner adds a manager and a staff member, who can log in', async () => {
    const owner = await signupOwner(app);
    const manager = await addStaff(owner.tokens.accessToken, 'MANAGER');
    const staff = await addStaff(owner.tokens.accessToken, 'STAFF');
    expect(manager.member.libraryId).toBe(owner.library.id);

    expect((await login(manager.email)).user.role).toBe('MANAGER');
    expect((await login(staff.email)).user.role).toBe('STAFF');

    const list = await http().get('/api/staff').set(bearer(owner.tokens.accessToken)).expect(200);
    expect((list.body as StaffMember[]).map((m) => m.role).sort()).toEqual([
      'MANAGER',
      'OWNER',
      'STAFF',
    ]);
  });

  it('staff cannot manage logins; managers can only manage staff', async () => {
    const owner = await signupOwner(app);
    const manager = await addStaff(owner.tokens.accessToken, 'MANAGER');
    const staff = await addStaff(owner.tokens.accessToken, 'STAFF');
    const managerToken = (await login(manager.email)).tokens.accessToken;
    const staffToken = (await login(staff.email)).tokens.accessToken;

    await http().get('/api/staff').set(bearer(staffToken)).expect(403);

    await http()
      .post('/api/staff')
      .set(bearer(managerToken))
      .send({
        name: 'Another Manager',
        email: uniqueEmail('m2'),
        role: 'MANAGER',
        password: PASSWORD,
      })
      .expect(403);
    await addStaff(managerToken, 'STAFF');

    // A manager cannot touch the owner or another manager, only staff.
    await http()
      .patch(`/api/staff/${owner.user.id}`)
      .set(bearer(managerToken))
      .send({ isActive: false })
      .expect(403);
    await http()
      .patch(`/api/staff/${staff.member.id}`)
      .set(bearer(managerToken))
      .send({ name: 'Renamed Staff' })
      .expect(200);
  });

  it('a deactivated login cannot sign in and its sessions end', async () => {
    const owner = await signupOwner(app);
    const staff = await addStaff(owner.tokens.accessToken, 'STAFF');
    const session = await login(staff.email);

    await http()
      .patch(`/api/staff/${staff.member.id}`)
      .set(bearer(owner.tokens.accessToken))
      .send({ isActive: false })
      .expect(200);

    await http()
      .post('/api/auth/login')
      .send({ identifier: staff.email, password: PASSWORD })
      .expect(403);
    await http().get('/api/auth/me').set(bearer(session.tokens.accessToken)).expect(401);
    await http()
      .post('/api/auth/refresh')
      .send({ refreshToken: session.tokens.refreshToken })
      .expect(401);
  });

  it('owner resets a staff password', async () => {
    const owner = await signupOwner(app);
    const staff = await addStaff(owner.tokens.accessToken, 'STAFF');
    await http()
      .post(`/api/staff/${staff.member.id}/reset-password`)
      .set(bearer(owner.tokens.accessToken))
      .send({ newPassword: 'Reset@12345' })
      .expect(204);
    await http()
      .post('/api/auth/login')
      .send({ identifier: staff.email, password: PASSWORD })
      .expect(401);
    await login(staff.email, 'Reset@12345');
  });

  it('two libraries cannot see or change each other’s users', async () => {
    const libraryA = await signupOwner(app, 'Library A');
    const libraryB = await signupOwner(app, 'Library B');
    const staffOfA = await addStaff(libraryA.tokens.accessToken, 'STAFF');

    const listB = await http()
      .get('/api/staff')
      .set(bearer(libraryB.tokens.accessToken))
      .expect(200);
    const idsB = (listB.body as StaffMember[]).map((m) => m.id);
    expect(idsB).toEqual([libraryB.user.id]);
    expect(idsB).not.toContain(staffOfA.member.id);

    // B's owner gets 404 (not 403) for A's user, so B cannot even learn it exists.
    await http()
      .patch(`/api/staff/${staffOfA.member.id}`)
      .set(bearer(libraryB.tokens.accessToken))
      .send({ isActive: false })
      .expect(404);
    await http()
      .post(`/api/staff/${staffOfA.member.id}/reset-password`)
      .set(bearer(libraryB.tokens.accessToken))
      .send({ newPassword: 'Hacked@12345' })
      .expect(404);

    // A's staff login still works with its own password.
    await login(staffOfA.email);
  });

  it('rejects a malformed id with 400', async () => {
    const owner = await signupOwner(app);
    await http()
      .patch('/api/staff/not-a-uuid')
      .set(bearer(owner.tokens.accessToken))
      .send({ name: 'Name' })
      .expect(400);
  });
});
