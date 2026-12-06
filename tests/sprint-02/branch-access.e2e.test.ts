import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { BranchSummary, Floor, StaffMember } from '@libms/shared';
import { createTestApp } from '../helpers/app.js';
import { addStaffLogin, bearer, createBranch, signupOwner } from '../helpers/fixtures.js';

describe('Sprint 2 · who can change which branch (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('the first branch is given to existing staff; later logins get the only branch by default', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const early = await addStaffLogin(app, token, 'STAFF');
    expect(early.member.branchIds).toEqual([]);

    const branch = await createBranch(app, token);
    const late = await addStaffLogin(app, token, 'MANAGER');
    expect(late.member.branchIds).toEqual([branch.id]);

    const staff = (await http().get('/api/staff').set(bearer(token)).expect(200))
      .body as StaffMember[];
    expect(staff.find((m) => m.id === early.member.id)?.branchIds).toEqual([branch.id]);

    // With two branches nothing is assumed.
    await createBranch(app, token, 'Second');
    const unassigned = await addStaffLogin(app, token, 'STAFF');
    expect(unassigned.member.branchIds).toEqual([]);
  });

  it('managers change the layout of their own branch only; plans and branches stay with the owner', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const mine = await createBranch(app, token, 'Mine');
    const other = await createBranch(app, token, 'Other');
    const manager = await addStaffLogin(app, token, 'MANAGER', { branchIds: [mine.id] });

    const visible = (await http().get('/api/branches').set(bearer(manager.token)).expect(200))
      .body as BranchSummary[];
    expect(visible.map((b) => b.id)).toEqual([mine.id]);

    // Own branch: floors and shifts yes.
    const floor = (
      await http()
        .post(`/api/branches/${mine.id}/floors`)
        .set(bearer(manager.token))
        .send({ name: 'Hall', rows: 1, cols: 2 })
        .expect(201)
    ).body as Floor;
    const shift = await http()
      .post(`/api/branches/${mine.id}/shifts`)
      .set(bearer(manager.token))
      .send({ name: 'Morning', startTime: '06:00', endTime: '12:00' })
      .expect(201);

    // Prices, branch details and new branches: owner only.
    await http()
      .post(`/api/branches/${mine.id}/plans`)
      .set(bearer(manager.token))
      .send({
        name: 'Monthly',
        shiftId: (shift.body as { id: string }).id,
        durationUnit: 'MONTH',
        durationCount: 1,
        pricePaise: 1,
      })
      .expect(403);
    await http()
      .patch(`/api/branches/${mine.id}`)
      .set(bearer(manager.token))
      .send({ name: 'Renamed' })
      .expect(403);
    await http().post('/api/branches').set(bearer(manager.token)).send({ name: 'New' }).expect(403);

    // Another branch of the same library: no.
    await http().get(`/api/branches/${other.id}/floors`).set(bearer(manager.token)).expect(403);
    await http()
      .post(`/api/branches/${other.id}/floors`)
      .set(bearer(manager.token))
      .send({ name: 'Hall', rows: 1, cols: 1 })
      .expect(403);

    // Owner moves the manager to the other branch: access follows.
    const moved = (
      await http()
        .patch(`/api/staff/${manager.member.id}/branches`)
        .set(bearer(token))
        .send({ branchIds: [other.id] })
        .expect(200)
    ).body as StaffMember;
    expect(moved.branchIds).toEqual([other.id]);
    await http()
      .patch(`/api/floors/${floor.id}`)
      .set(bearer(manager.token))
      .send({ name: 'Renamed' })
      .expect(403);
    await http().get(`/api/branches/${other.id}/floors`).set(bearer(manager.token)).expect(200);

    // Only the owner assigns branches.
    await http()
      .patch(`/api/staff/${manager.member.id}/branches`)
      .set(bearer(manager.token))
      .send({ branchIds: [mine.id] })
      .expect(403);
  });

  it('staff can see their branch setup but not change it', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const branch = await createBranch(app, token);
    const staff = await addStaffLogin(app, token, 'STAFF');

    await http().get(`/api/branches/${branch.id}`).set(bearer(staff.token)).expect(200);
    await http().get(`/api/branches/${branch.id}/floors`).set(bearer(staff.token)).expect(200);
    await http().get(`/api/branches/${branch.id}/shifts`).set(bearer(staff.token)).expect(200);
    await http().get(`/api/branches/${branch.id}/plans`).set(bearer(staff.token)).expect(200);
    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(staff.token))
      .send({ name: 'Hall', rows: 1, cols: 1 })
      .expect(403);
    await http()
      .post(`/api/branches/${branch.id}/holidays`)
      .set(bearer(staff.token))
      .send({ date: '2027-08-15', name: 'Independence Day' })
      .expect(403);
  });

  it('a manager adds staff only to their own branches', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const mine = await createBranch(app, token, 'Mine');
    const other = await createBranch(app, token, 'Other');
    const manager = await addStaffLogin(app, token, 'MANAGER', { branchIds: [mine.id] });

    const defaulted = await addStaffLogin(app, manager.token, 'STAFF');
    expect(defaulted.member.branchIds).toEqual([mine.id]);
    await http()
      .post('/api/staff')
      .set(bearer(manager.token))
      .send({
        name: 'Other Staff',
        email: 'x.' + Date.now() + '@test.libms.in',
        role: 'STAFF',
        password: 'Secret@1234',
        branchIds: [other.id],
      })
      .expect(403);
  });

  it('libraries never see each other’s branches, floors, shifts or plans', async () => {
    const a = await signupOwner(app, 'Library A');
    const b = await signupOwner(app, 'Library B');
    const branchA = await createBranch(app, a.tokens.accessToken);
    const floorA = (
      await http()
        .post(`/api/branches/${branchA.id}/floors`)
        .set(bearer(a.tokens.accessToken))
        .send({ name: 'Hall', rows: 1, cols: 1 })
        .expect(201)
    ).body as Floor;
    const bToken = b.tokens.accessToken;

    expect((await http().get('/api/branches').set(bearer(bToken)).expect(200)).body).toEqual([]);
    await http().get(`/api/branches/${branchA.id}`).set(bearer(bToken)).expect(404);
    await http().get(`/api/branches/${branchA.id}/floors`).set(bearer(bToken)).expect(404);
    await http()
      .patch(`/api/floors/${floorA.id}`)
      .set(bearer(bToken))
      .send({ name: 'Mine now' })
      .expect(404);
    await http()
      .patch(`/api/floors/${floorA.id}/seats`)
      .set(bearer(bToken))
      .send({ seatIds: [floorA.seats[0]!.id], status: 'UNDER_REPAIR' })
      .expect(404);

    // B cannot hand A's branch to its own staff either.
    const staffB = await addStaffLogin(app, bToken, 'STAFF');
    await http()
      .patch(`/api/staff/${staffB.member.id}/branches`)
      .set(bearer(bToken))
      .send({ branchIds: [branchA.id] })
      .expect(400);
  });
});
