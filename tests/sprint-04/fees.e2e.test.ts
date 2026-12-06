import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import {
  addDays,
  todayInIndia,
  type ActivityPage,
  type Booking,
  type DuePage,
  type Floor,
  type Invoice,
  type Payment,
  type PaymentPage,
  type Plan,
  type Receipt,
  type Shift,
  type Student,
  type StudentFees,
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

/**
 * A branch with one floor (A1…A6, A6 has a locker) and two plans on the Morning shift:
 * Monthly ₹800 + admission ₹200 + deposit ₹500 + locker ₹100, and Weekly ₹250 (no extras).
 */
async function setup(app: INestApplication) {
  const http = () => request(app.getHttpServer());
  const owner = await signupOwner(app);
  const token = owner.tokens.accessToken;
  const branch = await createBranch(app, token);
  const floor = (
    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Ground', rows: 1, cols: 6, seatPrefix: 'A' })
      .expect(201)
  ).body as Floor;
  const seat = (label: string) => floor.seats.find((s) => s.label === label)!.id;
  await http()
    .patch(`/api/floors/${floor.id}/seats`)
    .set(bearer(token))
    .send({ seatIds: [seat('A6')], hasLocker: true })
    .expect(200);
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
    name: 'Monthly',
    shiftId: morning!.id,
    durationUnit: 'MONTH',
    durationCount: 1,
    pricePaise: 80_000,
    admissionFeePaise: 20_000,
    securityDepositPaise: 50_000,
    lockerFeePaise: 10_000,
  });
  const weekly = await plan({
    name: 'Weekly',
    shiftId: evening!.id,
    durationUnit: 'DAY',
    durationCount: 7,
    pricePaise: 25_000,
  });
  return { owner, token, branch, floor, seat, monthly, weekly };
}

describe('Sprint 4 · invoices, payments, dues (e2e)', () => {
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
  const fees = async (studentId: string, token = s.token) =>
    (await http().get(`/api/students/${studentId}/fees`).set(bearer(token)).expect(200))
      .body as StudentFees;
  const pay = (invoiceId: string, amountPaise: number, token = s.token, mode = 'CASH') =>
    http()
      .post(`/api/invoices/${invoiceId}/payments`)
      .set(bearer(token))
      .send({ amountPaise, mode });

  beforeAll(async () => {
    app = await createTestApp();
    s = await setup(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it('bills a new booking from its plan: first-time fees once, locker fee for a locker seat', async () => {
    const st = await admit('Riya', { plan: s.monthly, seat: 'A6' });
    const first = await fees(st.id);
    expect(first.invoices).toHaveLength(1);
    const invoice = first.invoices[0]!;
    expect(invoice.lines.map((l) => [l.kind, l.amountPaise])).toEqual([
      ['PLAN', 80_000],
      ['ADMISSION_FEE', 20_000],
      ['SECURITY_DEPOSIT', 50_000],
      ['LOCKER_FEE', 10_000],
    ]);
    expect(invoice).toMatchObject({
      totalPaise: 160_000,
      paidPaise: 0,
      duePaise: 160_000,
      dueDate: today,
      state: 'UNPAID',
    });
    expect(first).toMatchObject({ duePaise: 160_000, nextDueDate: today });

    // Renewal on a seat without a locker: the plan fee only.
    const renewal = (
      await http()
        .post(`/api/students/${st.id}/bookings`)
        .set(bearer(s.token))
        .send({ planId: s.monthly.id, seatId: s.seat('A1'), startDate: addDays(today, 40) })
        .expect(201)
    ).body as Booking;
    const after = await fees(st.id);
    const renewalInvoice = after.invoices.find((i) => i.bookingId === renewal.id)!;
    expect(renewalInvoice.lines.map((l) => l.kind)).toEqual(['PLAN']);
    expect(renewalInvoice.invoiceNo).toBe(invoice.invoiceNo + 1);
    expect(after.duePaise).toBe(240_000);
  });

  it('takes part payments with receipts, refuses paying more than is due', async () => {
    const st = await admit('Aman', { plan: s.weekly, seat: 'A2' });
    const invoice = (await fees(st.id)).invoices[0]!;
    expect(invoice.totalPaise).toBe(25_000);

    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    const first = (await pay(invoice.id, 10_000, staff.token, 'UPI').expect(201)).body as Payment;
    expect(first).toMatchObject({
      amountPaise: 10_000,
      mode: 'UPI',
      receivedByName: 'STAFF Person',
      paidOn: today,
    });
    await pay(invoice.id, 15_001).expect(400);
    const second = (await pay(invoice.id, 15_000).expect(201)).body as Payment;
    expect(second.receiptNo).toBe(first.receiptNo + 1);
    await pay(invoice.id, 100).expect(409);

    const paid = (await fees(st.id)).invoices[0]!;
    expect(paid).toMatchObject({ paidPaise: 25_000, duePaise: 0, state: 'PAID' });
    expect(paid.payments).toHaveLength(2);

    const receipt = (
      await http().get(`/api/payments/${second.id}/receipt`).set(bearer(staff.token)).expect(200)
    ).body as Receipt;
    expect(receipt).toMatchObject({
      student: { name: 'Aman' },
      branch: { name: 'Main Branch' },
      libraryName: 'Test Library',
      invoice: { totalPaise: 25_000, paidPaise: 25_000, duePaise: 0 },
    });
  });

  it('two payments racing for the same due: the database lets only one through', async () => {
    const st = await admit('Race', { plan: s.weekly, seat: 'A3' });
    const invoice = (await fees(st.id)).invoices[0]!;
    const results = await Promise.all([pay(invoice.id, 25_000), pay(invoice.id, 25_000)]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([201, 409]);
    expect((await fees(st.id)).invoices[0]!.paidPaise).toBe(25_000);
  });

  it('discounts: owner any amount, manager up to the owner limit, staff none; late fees by owner or manager', async () => {
    const st = await admit('Bina', { plan: s.weekly, seat: 'A4' });
    const invoice = (await fees(st.id)).invoices[0]!;
    const manager = await addStaffLogin(app, s.token, 'MANAGER', { branchIds: [s.branch.id] });
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    const discount = (token: string, amountPaise: number) =>
      http()
        .post(`/api/invoices/${invoice.id}/discount`)
        .set(bearer(token))
        .send({ amountPaise, reason: 'Sibling discount' });

    await discount(staff.token, 1_000).expect(403);
    await discount(manager.token, 1_000).expect(403); // no limit set yet
    await http()
      .patch('/api/fees/settings')
      .set(bearer(manager.token))
      .send({ managerDiscountLimitPaise: 5_000 })
      .expect(403);
    await http()
      .patch('/api/fees/settings')
      .set(bearer(s.token))
      .send({ managerDiscountLimitPaise: 5_000 })
      .expect(200);
    await discount(manager.token, 3_000).expect(200);
    const over = await discount(manager.token, 2_001).expect(403);
    expect(over.body.message).toContain('₹20 is left');
    await discount(s.token, 30_000).expect(400); // more than due
    const late = (
      await http()
        .post(`/api/invoices/${invoice.id}/late-fee`)
        .set(bearer(manager.token))
        .send({ amountPaise: 5_000, reason: 'Paid after the 5th' })
        .expect(200)
    ).body as Invoice;
    expect(late.totalPaise).toBe(25_000 - 3_000 + 5_000);
    await http()
      .post(`/api/invoices/${invoice.id}/late-fee`)
      .set(bearer(staff.token))
      .send({ amountPaise: 100, reason: 'Late' })
      .expect(403);
    // Waive the rest: the owner discounts what is due.
    const waived = (await discount(s.token, late.duePaise).expect(200)).body as Invoice;
    expect(waived).toMatchObject({ duePaise: 0, state: 'PAID' });
  });

  it('voiding: owner only; a payment comes off the invoice, an invoice only once nothing is paid', async () => {
    const st = await admit('Chetan', { plan: s.weekly, seat: 'A5' });
    const invoice = (await fees(st.id)).invoices[0]!;
    const payment = (await pay(invoice.id, 5_000).expect(201)).body as Payment;
    const manager = await addStaffLogin(app, s.token, 'MANAGER', { branchIds: [s.branch.id] });
    await http()
      .post(`/api/payments/${payment.id}/void`)
      .set(bearer(manager.token))
      .send({ reason: 'Typed wrong' })
      .expect(403);
    await http()
      .post(`/api/invoices/${invoice.id}/void`)
      .set(bearer(s.token))
      .send({ reason: 'Not needed' })
      .expect(409);
    const voided = (
      await http()
        .post(`/api/payments/${payment.id}/void`)
        .set(bearer(s.token))
        .send({ reason: 'Typed wrong' })
        .expect(200)
    ).body as Payment;
    expect(voided).toMatchObject({ voided: true, voidReason: 'Typed wrong' });
    await http()
      .post(`/api/payments/${payment.id}/void`)
      .set(bearer(s.token))
      .send({ reason: 'Again' })
      .expect(409);
    const inv = (
      await http()
        .post(`/api/invoices/${invoice.id}/void`)
        .set(bearer(s.token))
        .send({ reason: 'Not needed' })
        .expect(200)
    ).body as Invoice;
    expect(inv).toMatchObject({ status: 'VOID', state: 'VOID', duePaise: 0 });
    await pay(invoice.id, 100).expect(409);

    // A booking without an open invoice can be billed again.
    const again = (
      await http()
        .post(`/api/bookings/${invoice.bookingId}/invoice`)
        .set(bearer(s.token))
        .expect(201)
    ).body as Invoice;
    expect(again.totalPaise).toBe(25_000);
    await http()
      .post(`/api/bookings/${invoice.bookingId}/invoice`)
      .set(bearer(s.token))
      .expect(409);
  });

  it('cancelling a booking voids its unpaid invoice; a paid student cannot be deleted', async () => {
    const st = await admit('Deepa', { plan: s.weekly, seat: 'A1', startDate: addDays(today, 60) });
    const invoice = (await fees(st.id)).invoices[0]!;
    await http().post(`/api/bookings/${invoice.bookingId}/cancel`).set(bearer(s.token)).expect(200);
    expect((await fees(st.id)).invoices[0]).toMatchObject({ status: 'VOID', duePaise: 0 });

    const paidStudent = await admit('Esha', {
      plan: s.weekly,
      seat: 'A2',
      startDate: addDays(today, 60),
    });
    const paidInvoice = (await fees(paidStudent.id)).invoices[0]!;
    await pay(paidInvoice.id, 1_000).expect(201);
    await http().delete(`/api/students/${paidStudent.id}`).set(bearer(s.token)).expect(409);
    await http().delete(`/api/students/${st.id}`).set(bearer(s.token)).expect(204);
  });

  it("lists dues by bucket and students with fees due; staff see only today's collection", async () => {
    // Overdue: a booking that started 10 days ago, unpaid.
    const late = await admit('Farhan', {
      plan: s.weekly,
      seat: 'A3',
      startDate: addDays(today, -10),
    });
    // Due in 3 days.
    const soon = await admit('Gita', { plan: s.weekly, seat: 'A6', startDate: addDays(today, 3) });

    const dues = async (bucket: string) =>
      (
        await http()
          .get('/api/dues')
          .query({ branchId: s.branch.id, bucket })
          .set(bearer(s.token))
          .expect(200)
      ).body as DuePage;
    const overdue = await dues('overdue');
    const farhan = overdue.items.find((d) => d.studentName === 'Farhan')!;
    expect(farhan).toMatchObject({ daysOverdue: 10, duePaise: 25_000 });
    expect(overdue.items.map((d) => d.studentName)).not.toContain('Gita');
    expect((await dues('week')).items.map((d) => d.studentName)).toContain('Gita');
    expect((await dues('today')).items.every((d) => d.daysOverdue === 0)).toBe(true);
    const all = await dues('all');
    expect(all.duePaise).toBe(all.items.reduce((sum, d) => sum + d.duePaise, 0));

    const withDues = (
      await http()
        .get('/api/students')
        .query({ branchId: s.branch.id, filter: 'dues' })
        .set(bearer(s.token))
        .expect(200)
    ).body as StudentPage;
    const names = withDues.items.map((x) => x.name);
    expect(names).toEqual(expect.arrayContaining(['Farhan', 'Gita', 'Riya']));
    expect(names).not.toContain('Aman');
    expect(withDues.items.find((x) => x.name === 'Farhan')!.duePaise).toBe(25_000);
    expect((await fees(late.id)).nextDueDate).toBe(addDays(today, -10));
    expect((await fees(soon.id)).nextDueDate).toBe(addDays(today, 3));

    // Collection: a payment dated yesterday shows for the owner's range, not in staff's today-only view.
    await http()
      .post(`/api/invoices/${(await fees(late.id)).invoices[0]!.id}/payments`)
      .set(bearer(s.token))
      .send({ amountPaise: 5_000, mode: 'BANK', paidOn: addDays(today, -1) })
      .expect(201);
    await http()
      .post(`/api/invoices/${(await fees(late.id)).invoices[0]!.id}/payments`)
      .set(bearer(s.token))
      .send({ amountPaise: 100, mode: 'CASH', paidOn: addDays(today, 1) })
      .expect(400);
    const ownerView = (
      await http()
        .get('/api/payments')
        .query({ from: addDays(today, -1), to: today })
        .set(bearer(s.token))
        .expect(200)
    ).body as PaymentPage;
    expect(ownerView.byMode.BANK).toBe(5_000);
    expect(ownerView.collectedPaise).toBe(
      ownerView.items.filter((p) => !p.voided).reduce((sum, p) => sum + p.amountPaise, 0),
    );
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    const staffView = (
      await http()
        .get('/api/payments')
        .query({ from: addDays(today, -1) })
        .set(bearer(staff.token))
        .expect(200)
    ).body as PaymentPage;
    expect(staffView).toMatchObject({ from: today, to: today });
    expect(staffView.byMode.BANK).toBeUndefined();
  });

  it('writes every money action to the activity log; managers see their branches only', async () => {
    const owner = (await http().get('/api/activity').set(bearer(s.token)).expect(200))
      .body as ActivityPage;
    const actions = new Set(owner.items.map((a) => a.action));
    for (const action of [
      'invoice.create',
      'payment.create',
      'invoice.discount',
      'invoice.late_fee',
      'payment.void',
      'invoice.void',
    ]) {
      expect(actions).toContain(action);
    }
    expect(
      owner.items.some((a) => a.action === 'settings.discount_limit' && a.branchId === null),
    ).toBe(true);
    expect(owner.items[0]!.actorName).toBeTruthy();

    const other = await createBranch(app, s.token, 'Other branch');
    const manager = await addStaffLogin(app, s.token, 'MANAGER', { branchIds: [other.id] });
    const managerView = (await http().get('/api/activity').set(bearer(manager.token)).expect(200))
      .body as ActivityPage;
    expect(managerView.total).toBe(0);
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    await http().get('/api/activity').set(bearer(staff.token)).expect(403);
  });

  it('keeps money inside the library and the branches a user works at', async () => {
    const st = await admit('Hari', { plan: s.weekly, seat: 'A5', startDate: addDays(today, 90) });
    const invoice = (await fees(st.id)).invoices[0]!;
    const stranger = await signupOwner(app, 'Other Library');
    const t = stranger.tokens.accessToken;
    await http().get(`/api/students/${st.id}/fees`).set(bearer(t)).expect(404);
    await pay(invoice.id, 100, t).expect(404);
    const strangerDues = (
      await http().get('/api/dues').query({ bucket: 'all' }).set(bearer(t)).expect(200)
    ).body as DuePage;
    expect(strangerDues.total).toBe(0);

    const other = await createBranch(app, s.token, 'Third branch');
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [other.id] });
    await pay(invoice.id, 100, staff.token).expect(403);
    const staffDues = (
      await http().get('/api/dues').query({ bucket: 'all' }).set(bearer(staff.token)).expect(200)
    ).body as DuePage;
    expect(staffDues.total).toBe(0);
  });
});
