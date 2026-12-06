import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  addDays,
  planEndDate,
  todayInIndia,
  type Booking,
  type Floor,
  type Occupancy,
  type Plan,
  type Shift,
  type Student,
  type StudentPage,
} from '@libms/shared';
import { createTestApp } from '../helpers/app.js';
import {
  addStaffLogin,
  bearer,
  createBranch,
  signupOwner,
  uniquePhone,
} from '../helpers/fixtures.js';

const today = todayInIndia();

/** A branch with one 2 x 5 floor (A1…A10), four shifts and a monthly plan for each. */
async function setupBranch(app: INestApplication) {
  const http = () => request(app.getHttpServer());
  const owner = await signupOwner(app);
  const token = owner.tokens.accessToken;
  const branch = await createBranch(app, token);
  const floor = (
    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Ground floor', rows: 2, cols: 5, seatPrefix: 'A' })
      .expect(201)
  ).body as Floor;
  const shifts = (
    await http()
      .post(`/api/branches/${branch.id}/shifts/bulk`)
      .set(bearer(token))
      .send({
        shifts: [
          { name: 'Morning', startTime: '06:00', endTime: '12:00' },
          { name: 'Afternoon', startTime: '12:00', endTime: '18:00' },
          { name: 'Full day', startTime: '06:00', endTime: '22:00' },
          { name: 'Night', startTime: '22:00', endTime: '06:00' },
        ],
      })
      .expect(201)
  ).body as Shift[];
  const plans: Record<string, Plan> = {};
  for (const shift of shifts) {
    plans[shift.name] = (
      await http()
        .post(`/api/branches/${branch.id}/plans`)
        .set(bearer(token))
        .send({
          name: `${shift.name} monthly`,
          shiftId: shift.id,
          durationUnit: 'MONTH',
          durationCount: 1,
          pricePaise: 80_000,
        })
        .expect(201)
    ).body as Plan;
  }
  plans['Morning 3 days'] = (
    await http()
      .post(`/api/branches/${branch.id}/plans`)
      .set(bearer(token))
      .send({
        name: 'Morning trial',
        shiftId: shifts[0]!.id,
        durationUnit: 'DAY',
        durationCount: 3,
        pricePaise: 10_000,
      })
      .expect(201)
  ).body as Plan;
  const seat = (label: string) => floor.seats.find((s) => s.label === label)!.id;
  const shift = (name: string) => shifts.find((s) => s.name === name)!;
  return { owner, token, branch, floor, shifts, plans, seat, shift };
}

type Setup = Awaited<ReturnType<typeof setupBranch>>;

describe('Sprint 3 · students, admission and seat booking (e2e)', () => {
  let app: INestApplication;
  let s: Setup;
  const http = () => request(app.getHttpServer());

  const admit = (body: Record<string, unknown>, token = s.token) =>
    http()
      .post('/api/students')
      .set(bearer(token))
      .send({ branchId: s.branch.id, name: 'Student', phone: uniquePhone(), ...body });

  const book = (studentId: string, plan: string, seat: string, startDate = today) =>
    http()
      .post(`/api/students/${studentId}/bookings`)
      .set(bearer(s.token))
      .send({ planId: s.plans[plan]!.id, seatId: s.seat(seat), startDate });

  beforeAll(async () => {
    app = await createTestApp();
    s = await setupBranch(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('admits a student with a seat: admission number, plan end date, membership', async () => {
    const res = await admit({
      name: 'Riya Sharma',
      guardianName: 'Mr Sharma',
      examGoal: 'UPSC',
      idProofType: 'AADHAAR',
      idProofLast4: '12ab',
      booking: { planId: s.plans['Morning']!.id, seatId: s.seat('A1'), startDate: today },
    }).expect(201);
    const student = res.body as Student;
    expect(student).toMatchObject({
      name: 'Riya Sharma',
      status: 'ACTIVE',
      membership: 'ACTIVE',
      idProofLast4: '12AB',
    });
    expect(student.admissionNo).toBeGreaterThanOrEqual(1);
    expect(student.currentBooking).toMatchObject({
      seatLabel: 'A1',
      shiftName: 'Morning',
      startTime: '06:00',
      endTime: '12:00',
      startDate: today,
      endDate: planEndDate(today, 'MONTH', 1),
      status: 'ACTIVE',
    });

    const next = (await admit({ name: 'Second' }).expect(201)).body as Student;
    expect(next.admissionNo).toBe(student.admissionNo + 1);
    expect(next.membership).toBe('NO_SEAT');
  });

  it('refuses a second student with the same phone number', async () => {
    const phone = uniquePhone();
    await admit({ name: 'First', phone }).expect(201);
    const res = await admit({ name: 'Copy', phone }).expect(409);
    expect(res.body.message).toContain('First');
  });

  it('never books one seat twice for overlapping shift and dates', async () => {
    const a = (await admit({ name: 'Aman' }).expect(201)).body as Student;
    const b = (await admit({ name: 'Bina' }).expect(201)).body as Student;
    const c = (await admit({ name: 'Chetan' }).expect(201)).body as Student;
    await book(a.id, 'Morning', 'A2').expect(201);

    // Full day (06–22) overlaps Morning on the same seat.
    const clash = await book(b.id, 'Full day', 'A2').expect(409);
    expect(clash.body.message).toContain('Seat A2 is taken in the Morning shift by Aman');

    // Afternoon starts when Morning ends: allowed on the same seat.
    await book(b.id, 'Afternoon', 'A2').expect(201);
    // Night (22–06) crosses midnight; it touches but does not overlap Morning or Afternoon.
    await book(c.id, 'Night', 'A2').expect(201);

    // A later start that still overlaps the month is refused too.
    await book(c.id, 'Morning', 'A2', addDays(today, 10)).expect(409);
    // After the month ends the seat is free again.
    const after = addDays(planEndDate(today, 'MONTH', 1), 1);
    const d = (await admit({ name: 'Deepa' }).expect(201)).body as Student;
    await book(d.id, 'Morning', 'A2', after).expect(201);
  });

  it('never gives one student two seats in overlapping shifts', async () => {
    const st = (await admit({ name: 'Esha' }).expect(201)).body as Student;
    await book(st.id, 'Morning', 'A3').expect(201);
    const res = await book(st.id, 'Full day', 'A4').expect(409);
    expect(res.body.message).toContain('Esha already has seat A3 in the Morning shift');
    await book(st.id, 'Afternoon', 'A4').expect(201);
  });

  it('the database stops two bookings of one seat made at the same moment', async () => {
    const students = await Promise.all(
      ['Race One', 'Race Two', 'Race Three'].map(
        async (name) => (await admit({ name }).expect(201)).body as Student,
      ),
    );
    const results = await Promise.all(students.map((st) => book(st.id, 'Full day', 'A5')));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
  });

  it('changes seat from a date: the old booking ends the day before, a continuation starts', async () => {
    const st = (await admit({ name: 'Farhan' }).expect(201)).body as Student;
    const booking = (await book(st.id, 'Morning', 'A6').expect(201)).body as Booking;
    const from = addDays(today, 5);
    const moved = (
      await http()
        .post(`/api/bookings/${booking.id}/change-seat`)
        .set(bearer(s.token))
        .send({ seatId: s.seat('A7'), fromDate: from })
        .expect(200)
    ).body as Booking;
    expect(moved).toMatchObject({
      seatLabel: 'A7',
      startDate: from,
      endDate: booking.endDate,
      previousBookingId: booking.id,
    });

    const detail = (await http().get(`/api/students/${st.id}`).set(bearer(s.token)).expect(200))
      .body as Student;
    const old = detail.bookings.find((b) => b.id === booking.id)!;
    expect(old).toMatchObject({
      status: 'ENDED',
      endedReason: 'SEAT_CHANGE',
      endDate: addDays(from, -1),
    });

    // A6 is free again from the move date; a seat already taken is refused.
    const other = (await admit({ name: 'Gita' }).expect(201)).body as Student;
    await book(other.id, 'Morning', 'A6', from).expect(201);
    await http()
      .post(`/api/bookings/${moved.id}/change-seat`)
      .set(bearer(s.token))
      .send({ seatId: s.seat('A6'), fromDate: addDays(today, 6) })
      .expect(409);
  });

  it('swaps two students on the same shift', async () => {
    const h = (await admit({ name: 'Harsh' }).expect(201)).body as Student;
    const i = (await admit({ name: 'Isha' }).expect(201)).body as Student;
    const hb = (await book(h.id, 'Afternoon', 'A8').expect(201)).body as Booking;
    const ib = (await book(i.id, 'Afternoon', 'A9').expect(201)).body as Booking;
    const swapped = (
      await http()
        .post(`/api/bookings/${hb.id}/swap`)
        .set(bearer(s.token))
        .send({ otherBookingId: ib.id })
        .expect(200)
    ).body as Booking[];
    const byStudent = Object.fromEntries(swapped.map((b) => [b.studentName, b.seatLabel]));
    expect(byStudent).toEqual({ Harsh: 'A9', Isha: 'A8' });
  });

  it('ends early, cancels (owner and manager only) and marks a student as left', async () => {
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    const st = (await admit({ name: 'Jay' }).expect(201)).body as Student;
    const running = (await book(st.id, 'Night', 'A10').expect(201)).body as Booking;
    const later = (await book(st.id, 'Morning', 'A10', addDays(running.endDate, 1)).expect(201))
      .body as Booking;

    const ended = (
      await http()
        .post(`/api/bookings/${running.id}/end`)
        .set(bearer(staff.token))
        .send({ endDate: addDays(today, 3) })
        .expect(200)
    ).body as Booking;
    expect(ended).toMatchObject({
      status: 'ENDED',
      endedReason: 'ENDED_EARLY',
      endDate: addDays(today, 3),
    });

    await http().post(`/api/bookings/${later.id}/cancel`).set(bearer(staff.token)).expect(403);
    const cancelled = (
      await http().post(`/api/bookings/${later.id}/cancel`).set(bearer(s.token)).expect(200)
    ).body as Booking;
    expect(cancelled.status).toBe('CANCELLED');
    // A cancelled booking frees its seat.
    const k = (await admit({ name: 'Kiran' }).expect(201)).body as Student;
    await book(k.id, 'Morning', 'A10', later.startDate).expect(201);

    const left = (
      await http()
        .post(`/api/students/${st.id}/status`)
        .set(bearer(s.token))
        .send({ status: 'LEFT' })
        .expect(200)
    ).body as Student;
    expect(left.status).toBe('LEFT');
    expect(left.bookings.find((b) => b.id === running.id)).toMatchObject({
      endDate: today,
      endedReason: 'LEFT',
    });
    // A student who left cannot be booked.
    await book(st.id, 'Afternoon', 'A10').expect(409);
  });

  it('lists students with filters, search and the seat-wise occupancy', async () => {
    const trial = (
      await admit({
        name: 'Lalit Expiring',
        booking: {
          planId: s.plans['Morning 3 days']!.id,
          seatId: s.seat('A1'),
          startDate: addDays(planEndDate(today, 'MONTH', 1), 1),
        },
      }).expect(201)
    ).body as Student;
    expect(trial.membership).toBe('UPCOMING');

    const list = async (query: Record<string, string>) =>
      (
        await http()
          .get('/api/students')
          .query({ branchId: s.branch.id, ...query })
          .set(bearer(s.token))
          .expect(200)
      ).body as StudentPage;

    const all = await list({});
    expect(all.total).toBeGreaterThan(10);
    expect((await list({ filter: 'upcoming' })).items.map((x) => x.name)).toContain(
      'Lalit Expiring',
    );
    expect((await list({ filter: 'left' })).items.map((x) => x.name)).toEqual(['Jay']);
    expect((await list({ q: 'riya' })).items.map((x) => x.name)).toEqual(['Riya Sharma']);
    expect((await list({ q: String(trial.admissionNo) })).items.map((x) => x.name)).toContain(
      'Lalit Expiring',
    );
    const page = await list({ pageSize: '5', page: '2' });
    expect(page.items).toHaveLength(5);
    expect(page.page).toBe(2);

    const occupancy = (
      await http()
        .get(`/api/branches/${s.branch.id}/occupancy`)
        .query({ shiftId: s.shift('Morning').id })
        .set(bearer(s.token))
        .expect(200)
    ).body as Occupancy;
    const states = Object.fromEntries(
      occupancy.floors[0]!.seats.map((seat) => [seat.label, seat.state]),
    );
    expect(states).toMatchObject({ A1: 'BOOKED', A2: 'BOOKED', A3: 'BOOKED', A4: 'FREE' });
    expect(occupancy.floors[0]!.seats.find((x) => x.label === 'A1')!.bookings[0]!.studentName).toBe(
      'Riya Sharma',
    );
    expect(occupancy.counts.total).toBe(10);

    // With a plan, the whole plan period must be free: A4 has an afternoon booking but morning is free.
    const forPlan = (
      await http()
        .get(`/api/branches/${s.branch.id}/occupancy`)
        .query({ planId: s.plans['Morning']!.id })
        .set(bearer(s.token))
        .expect(200)
    ).body as Occupancy;
    expect(forPlan.floors[0]!.seats.find((x) => x.label === 'A4')!.state).toBe('FREE');
    await http().get(`/api/branches/${s.branch.id}/occupancy`).set(bearer(s.token)).expect(400);
  });

  it('shows a membership as expiring in its last week', async () => {
    const owner2 = await setupBranch(app);
    const st = (
      await http()
        .post('/api/students')
        .set(bearer(owner2.token))
        .send({
          branchId: owner2.branch.id,
          name: 'Mohan',
          phone: uniquePhone(),
          booking: {
            planId: owner2.plans['Morning 3 days']!.id,
            seatId: owner2.seat('A1'),
            startDate: today,
          },
        })
        .expect(201)
    ).body as Student;
    expect(st.membership).toBe('EXPIRING');
    const occupancy = (
      await http()
        .get(`/api/branches/${owner2.branch.id}/occupancy`)
        .query({ shiftId: owner2.shift('Morning').id })
        .set(bearer(owner2.token))
        .expect(200)
    ).body as Occupancy;
    expect(occupancy.counts).toMatchObject({ booked: 0, expiring: 1, free: 9 });
  });

  it('keeps seats, plans and shifts with booking history', async () => {
    await http()
      .post(`/api/floors/${s.floor.id}/seats/remove`)
      .set(bearer(s.token))
      .send({ seatIds: [s.seat('A1')] })
      .expect(409);
    await http().delete(`/api/floors/${s.floor.id}`).set(bearer(s.token)).expect(409);
    await http().delete(`/api/plans/${s.plans['Morning']!.id}`).set(bearer(s.token)).expect(409);
  });
});

describe('Sprint 3 · student files and tenancy (e2e)', () => {
  let app: INestApplication;
  let s: Setup;
  const http = () => request(app.getHttpServer());
  const PNG = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('0000000d49484452000000010000000108060000001f15c489', 'hex'),
  ]);
  const PDF = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n');

  beforeAll(async () => {
    app = await createTestApp();
    s = await setupBranch(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('uploads, serves and removes a photo and an ID proof', async () => {
    const st = (
      await http()
        .post('/api/students')
        .set(bearer(s.token))
        .send({ branchId: s.branch.id, name: 'Nidhi', phone: uniquePhone() })
        .expect(201)
    ).body as Student;

    const withPhoto = (
      await http()
        .put(`/api/students/${st.id}/photo`)
        .set(bearer(s.token))
        .attach('file', PNG, { filename: 'me.png', contentType: 'image/png' })
        .expect(200)
    ).body as Student;
    expect(withPhoto.hasPhoto).toBe(true);

    const photo = await http()
      .get(`/api/students/${st.id}/photo`)
      .set(bearer(s.token))
      .buffer(true)
      .expect(200);
    expect(photo.headers['content-type']).toContain('image/png');
    expect(photo.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.compare(photo.body as Buffer, PNG)).toBe(0);

    // The type comes from the bytes, not the name: a PDF is no photo, a text file is nothing.
    await http()
      .put(`/api/students/${st.id}/photo`)
      .set(bearer(s.token))
      .attach('file', PDF, { filename: 'me.png', contentType: 'image/png' })
      .expect(400);
    await http()
      .put(`/api/students/${st.id}/id-proof`)
      .set(bearer(s.token))
      .attach('file', Buffer.from('hello'), { filename: 'id.pdf', contentType: 'application/pdf' })
      .expect(400);
    const withProof = (
      await http()
        .put(`/api/students/${st.id}/id-proof`)
        .set(bearer(s.token))
        .attach('file', PDF, { filename: 'aadhaar.pdf', contentType: 'application/pdf' })
        .expect(200)
    ).body as Student;
    expect(withProof.hasIdProof).toBe(true);

    // Too big for a photo (2 MB).
    await http()
      .put(`/api/students/${st.id}/photo`)
      .set(bearer(s.token))
      .attach('file', Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]), { filename: 'big.png' })
      .expect(413);

    await http().delete(`/api/students/${st.id}/photo`).set(bearer(s.token)).expect(204);
    await http().get(`/api/students/${st.id}/photo`).set(bearer(s.token)).expect(404);
  });

  it('keeps students inside their library and assigned branches', async () => {
    const st = (
      await http()
        .post('/api/students')
        .set(bearer(s.token))
        .send({ branchId: s.branch.id, name: 'Om', phone: uniquePhone() })
        .expect(201)
    ).body as Student;

    const stranger = await setupBranch(app);
    await http().get(`/api/students/${st.id}`).set(bearer(stranger.token)).expect(404);
    await http().get(`/api/students/${st.id}/photo`).set(bearer(stranger.token)).expect(404);
    const strangerList = (await http().get('/api/students').set(bearer(stranger.token)).expect(200))
      .body as StudentPage;
    expect(strangerList.items.map((x) => x.id)).not.toContain(st.id);
    // Booking a seat of another library's branch is refused.
    await http()
      .post(`/api/students/${st.id}/bookings`)
      .set(bearer(s.token))
      .send({
        planId: stranger.plans['Morning']!.id,
        seatId: stranger.seat('A1'),
        startDate: today,
      })
      .expect(400);

    // Staff of another branch of the same library cannot see the student.
    const other = await createBranch(app, s.token, 'Second branch');
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [other.id] });
    await http().get(`/api/students/${st.id}`).set(bearer(staff.token)).expect(403);
    await http()
      .post('/api/students')
      .set(bearer(staff.token))
      .send({ branchId: s.branch.id, name: 'Nope', phone: uniquePhone() })
      .expect(403);
    const staffList = (await http().get('/api/students').set(bearer(staff.token)).expect(200))
      .body as StudentPage;
    expect(staffList.total).toBe(0);

    // Only the owner deletes a student.
    const manager = await addStaffLogin(app, s.token, 'MANAGER', { branchIds: [s.branch.id] });
    await http().delete(`/api/students/${st.id}`).set(bearer(manager.token)).expect(403);
    await http().delete(`/api/students/${st.id}`).set(bearer(s.token)).expect(204);
  });
});
