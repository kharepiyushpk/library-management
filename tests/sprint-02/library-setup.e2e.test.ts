import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { Branch, BranchSummary, Floor, Holiday, Plan, Shift } from '@libms/shared';
import { createTestApp } from '../helpers/app.js';
import { bearer, createBranch, signupOwner } from '../helpers/fixtures.js';

describe('Sprint 2 · library setup: branches, floors, seats, shifts, plans (e2e)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('owner sets up a whole branch: details, floor with seats, shifts, plans', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;

    const branchRes = await http()
      .post('/api/branches')
      .set(bearer(token))
      .send({
        name: 'Vijay Nagar',
        address: '12, Scheme 54',
        city: 'Indore',
        pincode: '452010',
        phone: '9876543210',
        gstin: '23aapfu0939f1zv',
        openTime: '06:00',
        closeTime: '23:00',
        rules: 'Keep silence. No food inside.',
      })
      .expect(201);
    const branch = branchRes.body as Branch;
    expect(branch).toMatchObject({
      openTime: '06:00',
      closeTime: '23:00',
      gstin: '23AAPFU0939F1ZV',
      isActive: true,
    });

    // One floor of 4 rows x 10 seats, numbered A1…A40, all AC.
    const floorRes = await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Ground floor', rows: 4, cols: 10, seatPrefix: 'A', hasAc: true })
      .expect(201);
    const floor = floorRes.body as Floor;
    expect(floor.seats).toHaveLength(40);
    expect(floor.seats[0]).toMatchObject({
      label: 'A1',
      row: 0,
      col: 0,
      hasAc: true,
      status: 'ACTIVE',
    });
    expect(floor.seats[39]).toMatchObject({ label: 'A40', row: 3, col: 9 });

    // Presets in one go.
    const shiftsRes = await http()
      .post(`/api/branches/${branch.id}/shifts/bulk`)
      .set(bearer(token))
      .send({
        shifts: [
          { name: 'Morning', startTime: '06:00', endTime: '12:00' },
          { name: 'Evening', startTime: '18:00', endTime: '23:00' },
          { name: 'Night', startTime: '22:00', endTime: '06:00' },
        ],
      })
      .expect(201);
    const [morning, , night] = shiftsRes.body as Shift[];
    expect(morning).toMatchObject({
      startMinute: 360,
      endMinute: 720,
      durationMinutes: 360,
      sortOrder: 0,
    });
    expect(night).toMatchObject({ startTime: '22:00', endTime: '06:00', durationMinutes: 480 });

    const planRes = await http()
      .post(`/api/branches/${branch.id}/plans`)
      .set(bearer(token))
      .send({
        name: 'Morning · 1 month',
        shiftId: morning!.id,
        durationUnit: 'MONTH',
        durationCount: 1,
        pricePaise: 80_000,
        admissionFeePaise: 20_000,
        securityDepositPaise: 50_000,
      })
      .expect(201);
    expect(planRes.body as Plan).toMatchObject({
      shiftName: 'Morning',
      pricePaise: 80_000,
      lockerFeePaise: 0,
    });

    const summary = (await http().get(`/api/branches/${branch.id}`).set(bearer(token)).expect(200))
      .body as BranchSummary;
    expect(summary.counts).toEqual({ floors: 1, seats: 40, shifts: 3, plans: 1 });

    const list = (await http().get('/api/branches').set(bearer(token)).expect(200))
      .body as BranchSummary[];
    expect(list.map((b) => b.id)).toEqual([branch.id]);
  });

  it('rejects duplicate names and bad input', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const branch = await createBranch(app, token, 'Main');

    await http().post('/api/branches').set(bearer(token)).send({ name: 'Main' }).expect(409);
    await http()
      .post('/api/branches')
      .set(bearer(token))
      .send({ name: 'Other', gstin: 'NOT-A-GSTIN' })
      .expect(400);
    await http()
      .post('/api/branches')
      .set(bearer(token))
      .send({ name: 'Half hours', openTime: '06:00' })
      .expect(400);

    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Hall', rows: 51, cols: 4 })
      .expect(400);
    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Hall', rows: 2, cols: 2 })
      .expect(201);
    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Hall', rows: 2, cols: 2 })
      .expect(409);

    await http()
      .post(`/api/branches/${branch.id}/shifts`)
      .set(bearer(token))
      .send({ name: 'Morning', startTime: '6 AM', endTime: '12:00' })
      .expect(400);
  });

  it('updates a branch: clears fields, switches to 24 hours, archives', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const res = await http()
      .post('/api/branches')
      .set(bearer(token))
      .send({ name: 'Branch', city: 'Bhopal', openTime: '07:00', closeTime: '22:00' })
      .expect(201);
    const id = (res.body as Branch).id;

    const updated = (
      await http()
        .patch(`/api/branches/${id}`)
        .set(bearer(token))
        .send({ city: '', open24Hours: true })
        .expect(200)
    ).body as Branch;
    expect(updated).toMatchObject({
      city: null,
      open24Hours: true,
      openTime: null,
      closeTime: null,
    });

    // Back to fixed hours needs both times.
    await http()
      .patch(`/api/branches/${id}`)
      .set(bearer(token))
      .send({ open24Hours: false, openTime: '06:00' })
      .expect(400);

    const archived = (
      await http()
        .patch(`/api/branches/${id}`)
        .set(bearer(token))
        .send({ isActive: false })
        .expect(200)
    ).body as Branch;
    expect(archived.isActive).toBe(false);
  });

  it('edits seats on the map: bulk change, renumber, add, remove, fill, resize', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const branch = await createBranch(app, token);
    let floor = (
      await http()
        .post(`/api/branches/${branch.id}/floors`)
        .set(bearer(token))
        .send({ name: 'Hall', rows: 2, cols: 3 })
        .expect(201)
    ).body as Floor;
    const [s1, s2, s3] = floor.seats;

    // Make two seats AC cabins with lockers, one under repair.
    floor = (
      await http()
        .patch(`/api/floors/${floor.id}/seats`)
        .set(bearer(token))
        .send({ seatIds: [s1!.id, s2!.id], type: 'CABIN', hasAc: true, hasLocker: true })
        .expect(200)
    ).body as Floor;
    expect(floor.seats.filter((s) => s.type === 'CABIN' && s.hasAc && s.hasLocker)).toHaveLength(2);
    await http()
      .patch(`/api/floors/${floor.id}/seats`)
      .set(bearer(token))
      .send({ seatIds: [s3!.id], status: 'UNDER_REPAIR' })
      .expect(200);

    // Renumbering to a number in use is a clash.
    await http()
      .patch(`/api/floors/${floor.id}/seats`)
      .set(bearer(token))
      .send({ seatIds: [s3!.id], label: '1' })
      .expect(409);
    await http()
      .patch(`/api/floors/${floor.id}/seats`)
      .set(bearer(token))
      .send({ seatIds: [s3!.id], label: 'C3' })
      .expect(200);

    // Remove the middle seat of row 1 to make an aisle, then add it back with the next number.
    floor = (
      await http()
        .post(`/api/floors/${floor.id}/seats/remove`)
        .set(bearer(token))
        .send({ seatIds: [s2!.id] })
        .expect(200)
    ).body as Floor;
    expect(floor.seats).toHaveLength(5);
    floor = (
      await http()
        .post(`/api/floors/${floor.id}/seats`)
        .set(bearer(token))
        .send({ row: 0, col: 1 })
        .expect(201)
    ).body as Floor;
    expect(floor.seats.find((s) => s.row === 0 && s.col === 1)?.label).toBe('7');
    await http()
      .post(`/api/floors/${floor.id}/seats`)
      .set(bearer(token))
      .send({ row: 0, col: 1 })
      .expect(409);
    await http()
      .post(`/api/floors/${floor.id}/seats`)
      .set(bearer(token))
      .send({ row: 5, col: 0 })
      .expect(400);

    // Grow the floor and fill the new row; shrinking past seats is refused.
    await http().patch(`/api/floors/${floor.id}`).set(bearer(token)).send({ rows: 1 }).expect(409);
    await http().patch(`/api/floors/${floor.id}`).set(bearer(token)).send({ rows: 3 }).expect(200);
    floor = (
      await http().post(`/api/floors/${floor.id}/fill`).set(bearer(token)).send({}).expect(201)
    ).body as Floor;
    expect(floor.seats).toHaveLength(9);
    expect(floor.seats.slice(-3).map((s) => s.label)).toEqual(['8', '9', '10']);

    // Seats of another floor cannot be touched through this one.
    const other = (
      await http()
        .post(`/api/branches/${branch.id}/floors`)
        .set(bearer(token))
        .send({ name: 'Other hall', rows: 1, cols: 1 })
        .expect(201)
    ).body as Floor;
    await http()
      .post(`/api/floors/${floor.id}/seats/remove`)
      .set(bearer(token))
      .send({ seatIds: [other.seats[0]!.id] })
      .expect(404);

    await http().delete(`/api/floors/${other.id}`).set(bearer(token)).expect(204);
    const floors = (
      await http().get(`/api/branches/${branch.id}/floors`).set(bearer(token)).expect(200)
    ).body as Floor[];
    expect(floors.map((f) => f.name)).toEqual(['Hall']);
  });

  it('a shift used by a plan cannot be deleted, only switched off; plans need a shift of the same branch', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const branch = await createBranch(app, token, 'One');
    const second = await createBranch(app, token, 'Two');
    const shift = (
      await http()
        .post(`/api/branches/${branch.id}/shifts`)
        .set(bearer(token))
        .send({ name: 'Morning', startTime: '06:00', endTime: '12:00' })
        .expect(201)
    ).body as Shift;
    const plan = (
      await http()
        .post(`/api/branches/${branch.id}/plans`)
        .set(bearer(token))
        .send({
          name: 'Monthly',
          shiftId: shift.id,
          durationUnit: 'MONTH',
          durationCount: 1,
          pricePaise: 70_000,
        })
        .expect(201)
    ).body as Plan;

    await http()
      .post(`/api/branches/${second.id}/plans`)
      .set(bearer(token))
      .send({
        name: 'Monthly',
        shiftId: shift.id,
        durationUnit: 'MONTH',
        durationCount: 1,
        pricePaise: 70_000,
      })
      .expect(400);

    await http().delete(`/api/shifts/${shift.id}`).set(bearer(token)).expect(409);
    const off = (
      await http()
        .patch(`/api/shifts/${shift.id}`)
        .set(bearer(token))
        .send({ isActive: false })
        .expect(200)
    ).body as Shift;
    expect(off.isActive).toBe(false);

    const repriced = (
      await http()
        .patch(`/api/plans/${plan.id}`)
        .set(bearer(token))
        .send({ pricePaise: 75_000 })
        .expect(200)
    ).body as Plan;
    expect(repriced.pricePaise).toBe(75_000);
    await http()
      .patch(`/api/plans/${plan.id}`)
      .set(bearer(token))
      .send({ durationCount: 30 })
      .expect(400);

    await http().delete(`/api/plans/${plan.id}`).set(bearer(token)).expect(204);
    await http().delete(`/api/shifts/${shift.id}`).set(bearer(token)).expect(204);
  });

  it('keeps a holiday calendar per branch', async () => {
    const owner = await signupOwner(app);
    const token = owner.tokens.accessToken;
    const branch = await createBranch(app, token);
    const holiday = (
      await http()
        .post(`/api/branches/${branch.id}/holidays`)
        .set(bearer(token))
        .send({ date: '2027-01-26', name: 'Republic Day' })
        .expect(201)
    ).body as Holiday;
    expect(holiday).toMatchObject({ date: '2027-01-26', name: 'Republic Day' });
    await http()
      .post(`/api/branches/${branch.id}/holidays`)
      .set(bearer(token))
      .send({ date: '2027-01-26', name: 'Again' })
      .expect(409);
    await http()
      .post(`/api/branches/${branch.id}/holidays`)
      .set(bearer(token))
      .send({ date: '2027-02-30', name: 'Not a date' })
      .expect(400);

    const list = (
      await http().get(`/api/branches/${branch.id}/holidays`).set(bearer(token)).expect(200)
    ).body as Holiday[];
    expect(list).toHaveLength(1);
    await http().delete(`/api/holidays/${holiday.id}`).set(bearer(token)).expect(204);
  });
});
