import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { vi } from 'vitest';
import { readSheet } from 'read-excel-file/node';
import writeXlsxFile from 'write-excel-file/node';
import {
  todayInIndia,
  type AdminLibrary,
  type Floor,
  type ImportResult,
  type MeResponse,
  type Plan,
  type Report,
  type Shift,
  type Student,
  type StudentFees,
  type StudentPage,
} from '@libms/shared';
import { createTestApp } from '../helpers/app.js';
import {
  PASSWORD,
  addStaffLogin,
  bearer,
  createBranch,
  signupOwner,
  uniquePhone,
} from '../helpers/fixtures.js';

// The API reads its env when AppModule is imported, so the admin list must be set before that.
const platformAdminEmail = vi.hoisted(() => {
  const email = `platform.${crypto.randomUUID().slice(0, 12)}@test.libms.in`;
  process.env.PLATFORM_ADMIN_EMAILS = email;
  return email;
});

const today = todayInIndia();
const monthStart = `${today.slice(0, 7)}-01`;

/** Collects a binary response (an .xlsx) into a Buffer. */
const binary = (res: request.Response, done: (err: Error | null, body: Buffer) => void) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => done(null, Buffer.concat(chunks)));
};

async function setup(app: INestApplication, name: string) {
  const http = () => request(app.getHttpServer());
  const owner = await signupOwner(app, name);
  const token = owner.tokens.accessToken;
  const branch = await createBranch(app, token);
  const floor = (
    await http()
      .post(`/api/branches/${branch.id}/floors`)
      .set(bearer(token))
      .send({ name: 'Ground', rows: 1, cols: 4, seatPrefix: 'A' })
      .expect(201)
  ).body as Floor;
  const [shift] = (
    await http()
      .post(`/api/branches/${branch.id}/shifts/bulk`)
      .set(bearer(token))
      .send({ shifts: [{ name: 'Full day', startTime: '06:00', endTime: '22:00' }] })
      .expect(201)
  ).body as Shift[];
  const plan = (
    await http()
      .post(`/api/branches/${branch.id}/plans`)
      .set(bearer(token))
      .send({
        name: 'Monthly',
        shiftId: shift!.id,
        durationUnit: 'MONTH',
        durationCount: 1,
        pricePaise: 80_000,
      })
      .expect(201)
  ).body as Plan;
  const admit = async (studentName: string, seat: string) =>
    (
      await http()
        .post('/api/students')
        .set(bearer(token))
        .send({
          branchId: branch.id,
          name: studentName,
          phone: uniquePhone(),
          booking: {
            planId: plan.id,
            seatId: floor.seats.find((s) => s.label === seat)!.id,
            startDate: today,
          },
        })
        .expect(201)
    ).body as Student;
  return { owner, token, branch, admit };
}

describe('Sprint 6 · reports, Excel import, platform admin (e2e)', () => {
  let app: INestApplication;
  let s: Awaited<ReturnType<typeof setup>>;
  let other: Awaited<ReturnType<typeof setup>>;
  let riya: Student;
  let aman: Student;
  const adminEmail = platformAdminEmail;
  const http = () => request(app.getHttpServer());
  const report = (kind: string, query = '', token = s.token) =>
    http()
      .get(`/api/reports/${kind}${query ? `?${query}` : ''}`)
      .set(bearer(token));

  beforeAll(async () => {
    app = await createTestApp();
    s = await setup(app, 'Report Library');
    other = await setup(app, 'Other Library');
    riya = await s.admit('Riya Sharma', 'A1');
    aman = await s.admit('Aman Verma', 'A2');
    await other.admit('Someone Else', 'A1');

    // Riya pays ₹500 of ₹800 in cash and comes in today; Aman pays nothing and never comes.
    const fees = (
      await http().get(`/api/students/${riya.id}/fees`).set(bearer(s.token)).expect(200)
    ).body as StudentFees;
    await http()
      .post(`/api/invoices/${fees.invoices[0]!.id}/payments`)
      .set(bearer(s.token))
      .send({ amountPaise: 50_000, mode: 'CASH' })
      .expect(201);
    await http()
      .post('/api/attendance/check-in')
      .set(bearer(s.token))
      .send({ studentId: riya.id })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('collection: the payments of the period with totals by mode', async () => {
    const body = (await report('collection').expect(200)).body as Report;
    expect(body).toMatchObject({ kind: 'collection', from: monthStart, to: today });
    expect(body.libraryName).toBe('Report Library');
    expect(body.rows).toHaveLength(1);
    expect(body.rows[0]).toMatchObject({ student: 'Riya Sharma', mode: 'Cash', amount: 50_000 });
    expect(body.totals.amount).toBe(50_000);
    expect(body.summary.find((x) => x.label === 'Cash')?.value).toBe(50_000);

    // A period before the payment is empty.
    const before = (await report('collection', `from=2026-01-01&to=2026-01-31`).expect(200))
      .body as Report;
    expect(before.rows).toEqual([]);
  });

  it('dues, occupancy and attendance add up', async () => {
    const dues = (await report('dues').expect(200)).body as Report;
    expect(dues.totals.due).toBe(30_000 + 80_000);
    expect(dues.summary.find((x) => x.label === 'Students owing')?.value).toBe(2);

    const occupancy = (await report('occupancy').expect(200)).body as Report;
    expect(occupancy.rows).toEqual([
      expect.objectContaining({ shift: 'Full day', seats: 4, booked: 2, free: 2, percent: 50 }),
    ]);

    const attendance = (await report('attendance').expect(200)).body as Report;
    const row = (name: string) => attendance.rows.find((r) => r.student === name)!;
    expect(row('Riya Sharma')).toMatchObject({ present: 1, bookedDays: 1, percent: 100 });
    expect(row('Aman Verma')).toMatchObject({ present: 0, lastVisit: null });
    expect(attendance.summary.find((x) => x.label === 'Never came')?.value).toBe(1);
  });

  it('downloads any report as an Excel file with the same rows', async () => {
    const file = await http()
      .get('/api/reports/dues/export')
      .set(bearer(s.token))
      .buffer(true)
      .parse(binary)
      .expect(200);
    expect(file.headers['content-type']).toContain('spreadsheetml');
    expect(file.headers['content-disposition']).toContain(`dues-report-${today}.xlsx`);
    const rows = await readSheet(file.body as Buffer);
    expect(rows[0]).toEqual(expect.arrayContaining(['Student', 'Due (₹)', 'Due date']));
    expect(
      rows
        .slice(1, -1)
        .map((r) => String(r[0]))
        .sort((a, b) => a.localeCompare(b)),
    ).toEqual(['Aman Verma', 'Riya Sharma']);
    expect(rows.at(-1)).toEqual(expect.arrayContaining(['Total', 1100]));
  });

  it('checks filters and roles, and keeps libraries apart', async () => {
    await report('collection', 'from=2026-12-10&to=2026-12-01').expect(400);
    await report('collection', 'from=2025-01-01&to=2026-12-01').expect(400);
    await report('salaries').expect(400);
    await report('dues', `branchId=${other.branch.id}`).expect(404);

    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    await report('collection', '', staff.token).expect(403);
    const manager = await addStaffLogin(app, s.token, 'MANAGER', { branchIds: [s.branch.id] });
    expect(
      ((await report('dues', '', manager.token).expect(200)).body as Report).rows,
    ).toHaveLength(2);

    const theirs = (await report('dues', '', other.token).expect(200)).body as Report;
    expect(theirs.rows.map((r) => r.student)).toEqual(['Someone Else']);
  });

  it('imports students from Excel: checks every row, skips mobiles already there', async () => {
    const template = await http()
      .get('/api/student-import/template')
      .set(bearer(s.token))
      .buffer(true)
      .parse(binary)
      .expect(200);
    const templateRows = await readSheet(template.body as Buffer);
    expect(templateRows[0]?.slice(0, 2)).toEqual(['Name', 'Mobile']);

    const fresh = uniquePhone();
    const sheet = await writeXlsxFile([
      ['Name', 'Mobile', 'DOB', 'Joining date', 'Father name'],
      ['Kavya Iyer', fresh, '15/08/2004', '01-12-2026', 'Ramesh Iyer'],
      ['R1ya', '12345', null, null, null],
      ['Duplicate Riya', riya.phone, null, null, null],
      ['Kavya Again', fresh, null, null, null],
      [null, null, null, null, null],
      ['Mohan Lal', uniquePhone(), null, null, null],
    ]).toBuffer();
    const upload = (dryRun: boolean) =>
      http()
        .post('/api/student-import')
        .set(bearer(s.token))
        .field('branchId', s.branch.id)
        .field('dryRun', String(dryRun))
        .attach('file', sheet, 'students.xlsx');

    const check = (await upload(true).expect(200)).body as ImportResult;
    expect(check).toMatchObject({ dryRun: true, total: 5, imported: 2, duplicates: 1 });
    expect(check.problems.map((p) => p.row)).toEqual([3, 5]);
    expect(check.problems[0]!.messages.join(' ')).toMatch(/Name: .*Mobile: /);
    expect(check.problems[1]!.messages).toEqual(['Mobile: same as row 2']);
    let list = (await http().get('/api/students').set(bearer(s.token)).expect(200))
      .body as StudentPage;
    expect(list.total).toBe(2); // nothing saved by the check

    const done = (await upload(false).expect(200)).body as ImportResult;
    expect(done).toMatchObject({ dryRun: false, imported: 2, duplicates: 1 });
    list = (await http().get('/api/students?q=Kavya').set(bearer(s.token)).expect(200))
      .body as StudentPage;
    const kavya = (
      await http().get(`/api/students/${list.items[0]!.id}`).set(bearer(s.token)).expect(200)
    ).body as Student;
    expect(kavya).toMatchObject({
      name: 'Kavya Iyer',
      admissionNo: 3,
      dateOfBirth: '2004-08-15',
      joinedOn: '2026-12-01',
      guardianName: 'Ramesh Iyer',
      currentBooking: null,
    });

    // The same file again: everyone is already there.
    const again = (await upload(false).expect(200)).body as ImportResult;
    expect(again).toMatchObject({ imported: 0, duplicates: 3 });

    await http()
      .post('/api/student-import')
      .set(bearer(s.token))
      .field('branchId', s.branch.id)
      .attach('file', Buffer.from('not a spreadsheet'), 'x.xlsx')
      .expect(400);
    const staff = await addStaffLogin(app, s.token, 'STAFF', { branchIds: [s.branch.id] });
    await http()
      .post('/api/student-import')
      .set(bearer(staff.token))
      .field('branchId', s.branch.id)
      .attach('file', sheet, 'students.xlsx')
      .expect(403);
  });

  it('platform admin lists every library and can suspend one', async () => {
    await http().get('/api/admin/libraries').set(bearer(s.token)).expect(403);
    const me = (await http().get('/api/auth/me').set(bearer(s.token)).expect(200))
      .body as MeResponse;
    expect(me.platformAdmin).toBe(false);

    const hq = (
      await http()
        .post('/api/auth/signup')
        .send({
          libraryName: 'HQ',
          ownerName: 'Admin Person',
          email: adminEmail,
          password: PASSWORD,
        })
        .expect(201)
    ).body as { tokens: { accessToken: string }; library: { id: string } };
    const token = hq.tokens.accessToken;
    expect(
      ((await http().get('/api/auth/me').set(bearer(token)).expect(200)).body as MeResponse)
        .platformAdmin,
    ).toBe(true);

    const libraries = (await http().get('/api/admin/libraries').set(bearer(token)).expect(200))
      .body as AdminLibrary[];
    const mine = libraries.find((l) => l.id === s.owner.library.id)!;
    expect(mine).toMatchObject({
      name: 'Report Library',
      ownerEmail: s.owner.email,
      branches: 1,
      activeStudents: 2,
      lastPaymentOn: today,
    });

    // Suspend: their token stops working at once and they cannot log in; activate brings them back.
    await http()
      .patch(`/api/admin/libraries/${other.owner.library.id}`)
      .set(bearer(token))
      .send({ status: 'SUSPENDED' })
      .expect(200);
    await http().get('/api/auth/me').set(bearer(other.token)).expect(401);
    await http()
      .post('/api/auth/login')
      .send({ identifier: other.owner.email, password: PASSWORD })
      .expect(403);
    await http()
      .patch(`/api/admin/libraries/${other.owner.library.id}`)
      .set(bearer(token))
      .send({ status: 'ACTIVE' })
      .expect(200);
    await http()
      .post('/api/auth/login')
      .send({ identifier: other.owner.email, password: PASSWORD })
      .expect(200);

    await http()
      .patch(`/api/admin/libraries/${hq.library.id}`)
      .set(bearer(token))
      .send({ status: 'SUSPENDED' })
      .expect(409);
    await http()
      .patch(`/api/admin/libraries/${other.owner.library.id}`)
      .set(bearer(token))
      .send({ status: 'DELETED' })
      .expect(400);
    expect(aman.name).toBe('Aman Verma');
  });
});
