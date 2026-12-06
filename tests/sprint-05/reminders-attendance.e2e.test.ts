import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  addDays,
  todayInIndia,
  type AttendanceDay,
  type CheckInResult,
  type Dashboard,
  type Floor,
  type MessageEntry,
  type MessagePage,
  type MessagesQueued,
  type MessagingSettings,
  type Plan,
  type Shift,
  type Student,
  type StudentAttendance,
  type StudentFees,
  type Visit,
} from '@libms/shared';
import { AttendanceService } from '../../apps/api/src/modules/attendance/attendance.service.js';
import { DailyProcessor } from '../../apps/api/src/modules/jobs/daily.processor.js';
import { MessagingService } from '../../apps/api/src/modules/messaging/messaging.service.js';
import { createTestApp } from '../helpers/app.js';
import {
  addStaffLogin,
  bearer,
  createBranch,
  signupOwner,
  uniquePhone,
} from '../helpers/fixtures.js';

const today = todayInIndia();

/** A branch with seats A1…A8, a Morning and an Evening shift, a monthly and a weekly plan. */
async function setup(app: INestApplication) {
  const http = () => request(app.getHttpServer());
  const owner = await signupOwner(app, 'Gyan Library');
  const token = owner.tokens.accessToken;
  const branch = await createBranch(app, token);
  const floor = (
    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Ground', rows: 2, cols: 4, seatPrefix: 'A' })
      .expect(201)
  ).body as Floor;
  const seat = (label: string) => floor.seats.find((s) => s.label === label)!.id;
  const [morning, evening] = (
    await http()
      .post(`/api/branches/${branch.id}/shifts/bulk`)
      .set(bearer(token))
      .send({
        shifts: [
          { name: 'Morning', startTime: '06:00', endTime: '12:00' },
          { name: 'Evening', startTime: '14:00', endTime: '20:00' },
        ],
      })
      .expect(201)
  ).body as Shift[];
  const plan = async (body: Record<string, unknown>) =>
    (
      await http()
        .post(`/api/branches/${branch.id}/plans`)
        .set(bearer(token))
        .send(body)
        .expect(201)
    ).body as Plan;
  const monthly = await plan({
    name: 'Morning monthly',
    shiftId: morning!.id,
    durationUnit: 'MONTH',
    durationCount: 1,
    pricePaise: 80_000,
  });
  const weekly = await plan({
    name: 'Evening weekly',
    shiftId: evening!.id,
    durationUnit: 'DAY',
    durationCount: 7,
    pricePaise: 25_000,
  });
  return { owner, token, branch, seat, morning: morning!, evening: evening!, monthly, weekly };
}

/** Waits until the queue worker has finished with every message of the list. */
async function settled(
  app: INestApplication,
  token: string,
  query: string,
  count: number,
): Promise<MessageEntry[]> {
  for (let i = 0; i < 60; i++) {
    const page = (
      await request(app.getHttpServer())
        .get(`/api/messages?${query}`)
        .set(bearer(token))
        .expect(200)
    ).body as MessagePage;
    if (page.items.length >= count && page.items.every((m) => m.status !== 'QUEUED'))
      return page.items;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Messages for ${query} were not sent in time`);
}

describe('Sprint 5 · WhatsApp messages and reminders (e2e)', () => {
  let app: INestApplication;
  let s: Awaited<ReturnType<typeof setup>>;
  const http = () => request(app.getHttpServer());

  const admit = async (
    name: string,
    booking?: { plan: Plan; seat: string; startDate?: string },
    token = s.token,
  ) =>
    (
      await http()
        .post('/api/students')
        .set(bearer(token))
        .send({
          branchId: s.branch.id,
          name,
          phone: uniquePhone(),
          ...(booking
            ? {
                booking: {
                  planId: booking.plan.id,
                  seatId: s.seat(booking.seat),
                  startDate: booking.startDate ?? today,
                },
              }
            : {}),
        })
        .expect(201)
    ).body as Student;
  const invoiceOf = async (studentId: string) =>
    (
      (await http().get(`/api/students/${studentId}/fees`).set(bearer(s.token)).expect(200))
        .body as StudentFees
    ).invoices[0]!;

  beforeAll(async () => {
    app = await createTestApp();
    s = await setup(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('sends a welcome on admission and a receipt after a payment, through the queue', async () => {
    const st = await admit('Asha Verma', { plan: s.monthly, seat: 'A1' });
    const [welcome] = await settled(app, s.token, `studentId=${st.id}&kind=WELCOME`, 1);
    expect(welcome).toMatchObject({
      kind: 'WELCOME',
      status: 'SENT',
      to: st.phone,
      language: 'EN',
      sentByName: 'Owner Name',
    });
    expect(welcome!.body).toContain('Welcome to Gyan Library, Asha Verma!');
    expect(welcome!.body).toContain('A1, Morning');

    const invoice = await invoiceOf(st.id);
    await http()
      .post(`/api/invoices/${invoice.id}/payments`)
      .set(bearer(s.token))
      .send({ amountPaise: 30_000, mode: 'UPI' })
      .expect(201);
    const [receipt] = await settled(app, s.token, `studentId=${st.id}&kind=RECEIPT`, 1);
    expect(receipt!.status).toBe('SENT');
    expect(receipt!.body).toContain('received ₹300 by UPI at Gyan Library');
    expect(receipt!.body).toContain('Balance due: ₹500');
  });

  it('runs the daily fee and plan-expiry reminders once, by the settings', async () => {
    const soon = await admit('Due Soon', {
      plan: s.monthly,
      seat: 'A2',
      startDate: addDays(today, 3),
    });
    const dueToday = await admit('Due Today', { plan: s.monthly, seat: 'A3' });
    const late = await admit('Paid Late', {
      plan: s.monthly,
      seat: 'A4',
      startDate: addDays(today, -3),
    });
    // Weekly plan from 5 days ago ends tomorrow: a plan-expiry reminder (1 day before).
    const ending = await admit('Ends Soon', {
      plan: s.weekly,
      seat: 'A5',
      startDate: addDays(today, -5),
    });
    const quiet = await admit('No Messages', { plan: s.monthly, seat: 'A6' });
    await http()
      .patch(`/api/students/${quiet.id}`)
      .set(bearer(s.token))
      .send({ messagesOff: true })
      .expect(200);

    const first = (
      await http().post('/api/messages/reminders/run').set(bearer(s.token)).expect(200)
    ).body as MessagesQueued;
    // Soon, today, late, the plan ending, and Asha (first test: ₹500 left, due today).
    expect(first.queued).toBe(5);
    const again = (
      await http().post('/api/messages/reminders/run').set(bearer(s.token)).expect(200)
    ).body as MessagesQueued;
    expect(again.queued).toBe(0);

    const kindOf = async (studentId: string) =>
      (await settled(app, s.token, `studentId=${studentId}`, 1))
        .filter((m) => m.kind !== 'WELCOME')
        .map((m) => m.kind);
    expect(await kindOf(soon.id)).toEqual(['FEE_DUE_SOON']);
    expect(await kindOf(dueToday.id)).toEqual(['FEE_DUE_TODAY']);
    expect(await kindOf(late.id)).toEqual(['FEE_OVERDUE']);
    // Its fee was due 5 days ago: not one of the "days after" (1, 3, 7).
    expect(await kindOf(ending.id)).toEqual(['PLAN_EXPIRY']);
    const overdue = (await settled(app, s.token, `studentId=${late.id}&kind=FEE_OVERDUE`, 1))[0]!;
    expect(overdue.body).toContain('(3 days ago)');
    expect(overdue.sentByName).toBeNull();
    // Messages turned off after the welcome: no reminder.
    const quietMessages = (
      await http().get(`/api/messages?studentId=${quiet.id}`).set(bearer(s.token)).expect(200)
    ).body as MessagePage;
    expect(quietMessages.items.map((m) => m.kind)).toEqual(['WELCOME']);
  });

  it('follows the settings: days, language, and only the owner changes them', async () => {
    const manager = await addStaffLogin(app, s.token, 'MANAGER', { branchIds: [s.branch.id] });
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    const defaults = (
      await http().get('/api/messages/settings').set(bearer(manager.token)).expect(200)
    ).body as MessagingSettings;
    expect(defaults).toMatchObject({
      remindersOn: true,
      sendHour: 9,
      feeDaysBefore: [3, 1, 0],
      feeDaysAfter: [1, 3, 7],
      expiryDaysBefore: [3, 1],
      driver: 'memory',
    });

    const body = {
      remindersOn: true,
      language: 'HI',
      sendHour: 8,
      feeDaysBefore: '5, 0, 5',
      feeDaysAfter: '2',
      expiryDaysBefore: '7',
      welcomeOn: false,
      receiptOn: true,
    };
    await http().patch('/api/messages/settings').set(bearer(manager.token)).send(body).expect(403);
    await http()
      .patch('/api/messages/settings')
      .set(bearer(s.token))
      .send({ ...body, sendHour: 23 })
      .expect(400);
    await http()
      .patch('/api/messages/settings')
      .set(bearer(s.token))
      .send({ ...body, feeDaysAfter: '1, x' })
      .expect(400);
    const saved = (
      await http().patch('/api/messages/settings').set(bearer(s.token)).send(body).expect(200)
    ).body as MessagingSettings;
    expect(saved).toMatchObject({
      language: 'HI',
      sendHour: 8,
      feeDaysBefore: [5, 0],
      welcomeOn: false,
    });

    // The hourly tick picks the library from 8 am, and keeps finding it (to catch up a run missed
    // while the server slept) until 9 pm; the dedupe keys stop repeats.
    const messaging = app.get(MessagingService);
    expect(await messaging.librariesDueAt(7)).not.toContain(s.owner.library.id);
    expect(await messaging.librariesDueAt(8)).toContain(s.owner.library.id);
    expect(await messaging.librariesDueAt(15)).toContain(s.owner.library.id);
    expect(await messaging.librariesDueAt(22)).not.toContain(s.owner.library.id);

    // Welcome is off now; a reminder due in 5 days goes out in Hindi.
    const st = await admit('Hindi Student', {
      plan: s.monthly,
      seat: 'A7',
      startDate: addDays(today, 5),
    });
    await http().post('/api/messages/reminders/run').set(bearer(s.token)).expect(200);
    const sent = await settled(app, s.token, `studentId=${st.id}`, 1);
    expect(sent.map((m) => m.kind)).toEqual(['FEE_DUE_SOON']);
    expect(sent[0]!.language).toBe('HI');
    expect(sent[0]!.body).toContain('नमस्ते Hindi Student');

    // Staff do not see the message log; managers do.
    await http().get('/api/messages').set(bearer(staff.token)).expect(403);
    await http().get('/api/messages').set(bearer(manager.token)).expect(200);
    await http().post('/api/messages/reminders/run').set(bearer(manager.token)).expect(403);
  });

  it('sends a fee reminder by hand once a day, and notices to chosen students', async () => {
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    const st = await admit('Manual Remind', { plan: s.weekly, seat: 'A8' });
    const invoice = await invoiceOf(st.id);
    await http().post(`/api/invoices/${invoice.id}/remind`).set(bearer(staff.token)).expect(201);
    const second = await http()
      .post(`/api/invoices/${invoice.id}/remind`)
      .set(bearer(staff.token))
      .expect(409);
    expect(second.body.message).toContain('already sent');
    await http()
      .post(`/api/invoices/${invoice.id}/payments`)
      .set(bearer(s.token))
      .send({ amountPaise: 25_000, mode: 'CASH' })
      .expect(201);
    await http().post(`/api/invoices/${invoice.id}/remind`).set(bearer(s.token)).expect(409);

    // Notice: the evening shift only (Ends Soon, Manual Remind); staff may not send notices.
    const notice = { branchId: s.branch.id, audience: 'shift', text: 'Library closed on\nSunday.' };
    await http().post('/api/messages/notice').set(bearer(s.token)).send(notice).expect(400);
    await http()
      .post('/api/messages/notice')
      .set(bearer(staff.token))
      .send({ ...notice, shiftId: s.evening.id })
      .expect(403);
    const queued = (
      await http()
        .post('/api/messages/notice')
        .set(bearer(s.token))
        .send({ ...notice, shiftId: s.evening.id })
        .expect(201)
    ).body as MessagesQueued;
    expect(queued).toEqual({ queued: 2, skipped: 0 });
    const [sent] = await settled(app, s.token, `studentId=${st.id}&kind=NOTICE`, 1);
    // Hindi since the settings test; new lines are flattened for WhatsApp.
    expect(sent!.body).toBe('Gyan Library की सूचना: Library closed on Sunday.');

    // Another library cannot remind this invoice.
    const other = await signupOwner(app);
    await http()
      .post(`/api/invoices/${invoice.id}/remind`)
      .set(bearer(other.tokens.accessToken))
      .expect(404);
  });

  it('schedules the hourly reminders and the nightly visit closing on the queue', async () => {
    const ids = await app.get(DailyProcessor).schedulerIds();
    expect(ids).toEqual(expect.arrayContaining(['hourly-reminders', 'nightly-close-visits']));
  });
});

describe('Sprint 5 · attendance and dashboard (e2e)', () => {
  let app: INestApplication;
  let s: Awaited<ReturnType<typeof setup>>;
  const http = () => request(app.getHttpServer());

  const admit = async (name: string, booking?: { plan: Plan; seat: string; startDate?: string }) =>
    (
      await http()
        .post('/api/students')
        .set(bearer(s.token))
        .send({
          branchId: s.branch.id,
          name,
          phone: uniquePhone(),
          ...(booking
            ? {
                booking: {
                  planId: booking.plan.id,
                  seatId: s.seat(booking.seat),
                  startDate: booking.startDate ?? today,
                },
              }
            : {}),
        })
        .expect(201)
    ).body as Student;
  const checkIn = (studentId: string, token = s.token) =>
    http().post('/api/attendance/check-in').set(bearer(token)).send({ studentId });
  const checkOut = (studentId: string, token = s.token) =>
    http().post('/api/attendance/check-out').set(bearer(token)).send({ studentId });

  beforeAll(async () => {
    app = await createTestApp();
    s = await setup(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('checks students in and out, once at a time, only with a seat for today', async () => {
    const ravi = await admit('Ravi', { plan: s.monthly, seat: 'A1' });
    const result = (await checkIn(ravi.id).expect(201)).body as CheckInResult;
    expect(result.visit).toMatchObject({
      studentName: 'Ravi',
      seatLabel: 'A1',
      shiftName: 'Morning',
      checkOutAt: null,
      checkedInByName: 'Owner Name',
      date: today,
    });
    expect(result).toMatchObject({ duePaise: 80_000, overdue: false });
    expect((await checkIn(ravi.id).expect(409)).body.message).toContain('already checked in');

    // Two desks at once: the database keeps one open visit.
    const meera = await admit('Meera', { plan: s.weekly, seat: 'A2' });
    const both = await Promise.all([checkIn(meera.id), checkIn(meera.id)]);
    expect(both.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);

    const noSeat = await admit('No Seat');
    expect((await checkIn(noSeat.id).expect(409)).body.message).toContain(
      'no seat booked for today',
    );
    const later = await admit('Starts Later', {
      plan: s.weekly,
      seat: 'A3',
      startDate: addDays(today, 2),
    });
    await checkIn(later.id).expect(409);
    const blocked = await admit('Blocked', { plan: s.monthly, seat: 'A4' });
    await http()
      .post(`/api/students/${blocked.id}/status`)
      .set(bearer(s.token))
      .send({ status: 'BLOCKED' })
      .expect(200);
    expect((await checkIn(blocked.id).expect(409)).body.message).toContain('blocked');

    const out = (await checkOut(ravi.id).expect(200)).body as Visit;
    expect(out.checkOutAt).not.toBeNull();
    await checkOut(ravi.id).expect(409);
    // Back again the same day: a second visit.
    await checkIn(ravi.id).expect(201);
  });

  it("shows the day's register: who came, who is inside, who is absent", async () => {
    const absentOne = await admit('Absent One', { plan: s.monthly, seat: 'A5' });
    const day = (
      await http().get(`/api/attendance?branchId=${s.branch.id}`).set(bearer(s.token)).expect(200)
    ).body as AttendanceDay;
    expect(day.date).toBe(today);
    expect(day.visits.filter((v) => v.studentName === 'Ravi')).toHaveLength(2);
    expect(day.insideCount).toBe(2); // Ravi (second visit) and Meera
    expect(day.absent.map((a) => a.studentName)).toEqual(expect.arrayContaining(['Absent One']));
    expect(day.absent.map((a) => a.studentName)).not.toContain('Blocked');
    expect(day.absent.find((a) => a.studentId === absentOne.id)).toMatchObject({
      seatLabel: 'A5',
      shiftName: 'Morning',
      startTime: '06:00',
    });
    await http().get(`/api/attendance?branchId=not-a-uuid`).set(bearer(s.token)).expect(400);
  });

  it("keeps a student's month and closes visits nobody checked out at night", async () => {
    const students = (await http().get(`/api/students?q=Meera`).set(bearer(s.token)).expect(200))
      .body.items as Student[];
    const meera = students[0]!;
    const month = (
      await http().get(`/api/students/${meera.id}/attendance`).set(bearer(s.token)).expect(200)
    ).body as StudentAttendance;
    expect(month).toMatchObject({ month: today.slice(0, 7), daysPresent: 1 });
    expect(month.inside?.studentName).toBe('Meera');

    // The nightly job, as if run tomorrow: today's open visits close at 23:59 India time.
    const closed = await app.get(AttendanceService).closeOpenVisits(addDays(today, 1));
    expect(closed).toBeGreaterThanOrEqual(2);
    const after = (
      await http().get(`/api/students/${meera.id}/attendance`).set(bearer(s.token)).expect(200)
    ).body as StudentAttendance;
    expect(after.inside).toBeNull();
    expect(after.visits[0]).toMatchObject({ autoClosed: true });
    expect(after.visits[0]!.checkOutAt).toBe(new Date(`${today}T23:59:59+05:30`).toISOString());
  });

  it('only people of the branch mark attendance; other libraries see nothing', async () => {
    const otherBranch = await createBranch(app, s.token, 'Second Branch');
    const outsider = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [otherBranch.id] });
    const st = await admit('Branch Check', { plan: s.weekly, seat: 'A6' });
    await checkIn(st.id, outsider.token).expect(403);
    await http()
      .get(`/api/attendance?branchId=${s.branch.id}`)
      .set(bearer(outsider.token))
      .expect(403);
    const other = await signupOwner(app);
    await checkIn(st.id, other.tokens.accessToken).expect(404);
  });

  it("gives the owner the day's numbers; staff see today's money only", async () => {
    const payer = await admit('Dash Payer', { plan: s.monthly, seat: 'A7' });
    const fees = (
      await http().get(`/api/students/${payer.id}/fees`).set(bearer(s.token)).expect(200)
    ).body as StudentFees;
    await http()
      .post(`/api/invoices/${fees.invoices[0]!.id}/payments`)
      .set(bearer(s.token))
      .send({ amountPaise: 50_000, mode: 'CASH' })
      .expect(201);
    // Overdue: started 2 days ago, unpaid.
    await admit('Dash Late', { plan: s.weekly, seat: 'A8', startDate: addDays(today, -2) });

    const dash = (
      await http().get(`/api/dashboard?branchId=${s.branch.id}`).set(bearer(s.token)).expect(200)
    ).body as Dashboard;
    expect(dash.collection).toMatchObject({
      todayPaise: 50_000,
      todayCount: 1,
      todayByMode: { CASH: 50_000 },
      monthPaise: 50_000,
    });
    expect(dash.dues.overduePaise).toBe(25_000);
    expect(dash.dues.defaulters).toBe(1);
    // Morning: Ravi A1, Blocked A4, Absent One A5, Dash Payer A7 → 4 of 8 seats.
    const morning = dash.occupancy[0]!.shifts.find((sh) => sh.name === 'Morning')!;
    expect(morning).toMatchObject({ seats: 8, booked: 4, free: 4, percent: 50 });
    // Meera's 7-day plan (A2) and Branch Check (A6) end within 7 days; Dash Late ends in 4 days.
    expect(dash.expiring.items.map((e) => e.studentName)).toEqual(
      expect.arrayContaining(['Meera', 'Branch Check', 'Dash Late']),
    );
    expect(dash.insideNow).toBe(0); // all closed by the nightly job in the test above
    expect(dash.students.admissionsThisMonth).toBeGreaterThanOrEqual(8);

    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    const staffView = (await http().get('/api/dashboard').set(bearer(staff.token)).expect(200))
      .body as Dashboard;
    expect(staffView.collection).toMatchObject({
      todayPaise: 50_000,
      monthPaise: null,
      monthByMode: null,
    });
  });
});
