import {
  addDays,
  addMonths,
  createStudentSchema,
  daysBetween,
  listStudentsQuerySchema,
  occupancyQuerySchema,
  planEndDate,
  todayInIndia,
  updateStudentSchema,
} from '@libms/shared';
import { membershipOf } from '../../apps/api/src/modules/students/students.service.js';

const uuid = '0b9f3c1e-8d2a-4c7b-9e1f-2a3b4c5d6e7f';
const day = (date: string) => new Date(`${date}T00:00:00Z`);
const span = (start: string, end: string) => ({ startDate: day(start), endDate: day(end) });

describe('Sprint 3 · dates', () => {
  it('today is the date in India, not UTC', () => {
    // 20:00 UTC on 31 Jan is 01:30 on 1 Feb in India.
    expect(todayInIndia(new Date('2027-01-31T20:00:00Z'))).toBe('2027-02-01');
    expect(todayInIndia(new Date('2027-01-31T18:00:00Z'))).toBe('2027-01-31');
  });

  it('adds days and months across month ends and leap years', () => {
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2027-11-15', 3)).toBe('2028-02-15');
    expect(daysBetween('2027-01-01', '2027-03-01')).toBe(59);
  });

  it('a plan ends the day before the same date next period; days count the start day', () => {
    expect(planEndDate('2027-01-15', 'MONTH', 1)).toBe('2027-02-14');
    expect(planEndDate('2027-01-31', 'MONTH', 1)).toBe('2027-02-27');
    expect(planEndDate('2027-01-15', 'MONTH', 3)).toBe('2027-04-14');
    expect(planEndDate('2027-01-01', 'DAY', 30)).toBe('2027-01-30');
    expect(planEndDate('2027-01-01', 'DAY', 1)).toBe('2027-01-01');
  });
});

describe('Sprint 3 · membership', () => {
  const today = '2027-03-10';

  it('works out where a student stands from their bookings', () => {
    expect(membershipOf([], today)).toBe('NO_SEAT');
    expect(membershipOf([span('2027-03-01', '2027-03-31')], today)).toBe('ACTIVE');
    expect(membershipOf([span('2027-03-01', '2027-03-17')], today)).toBe('EXPIRING');
    expect(membershipOf([span('2027-03-01', '2027-03-10')], today)).toBe('EXPIRING');
    expect(membershipOf([span('2027-03-11', '2027-04-10')], today)).toBe('UPCOMING');
    expect(membershipOf([span('2027-02-01', '2027-03-09')], today)).toBe('EXPIRED');
  });

  it('a renewal booked ahead keeps the student active', () => {
    expect(
      membershipOf([span('2027-03-01', '2027-03-12'), span('2027-03-13', '2027-04-12')], today),
    ).toBe('ACTIVE');
  });
});

describe('Sprint 3 · student schemas', () => {
  it('admission: required name and mobile, ID last 4 only, optional seat', () => {
    const ok = createStudentSchema.parse({
      branchId: uuid,
      name: '  Riya Sharma ',
      phone: '98765 43210',
      email: '',
      idProofType: 'AADHAAR',
      idProofLast4: '12ab',
      booking: { planId: uuid, seatId: uuid, startDate: '2027-03-01' },
    });
    expect(ok).toMatchObject({
      name: 'Riya Sharma',
      idProofLast4: '12AB',
      booking: { startDate: '2027-03-01' },
    });
    expect(ok.email).toBeUndefined();

    expect(createStudentSchema.safeParse({ branchId: uuid, name: 'A' }).success).toBe(false);
    expect(
      createStudentSchema.safeParse({ branchId: uuid, name: 'Riya', phone: '12345' }).success,
    ).toBe(false);
    // A full Aadhaar number is refused: only the last 4 are kept.
    expect(
      createStudentSchema.safeParse({
        branchId: uuid,
        name: 'Riya',
        phone: '9876543210',
        idProofLast4: '123456789012',
      }).success,
    ).toBe(false);
    expect(
      createStudentSchema.safeParse({
        branchId: uuid,
        name: 'Riya',
        phone: '9876543210',
        booking: { planId: uuid, seatId: uuid, startDate: '01-03-2027' },
      }).success,
    ).toBe(false);
  });

  it('edit: blank clears optional fields; an empty edit is refused', () => {
    expect(updateStudentSchema.parse({ email: '', notes: '' })).toMatchObject({
      email: null,
      notes: null,
    });
    expect(updateStudentSchema.safeParse({}).success).toBe(false);
  });

  it('list query: defaults and limits', () => {
    expect(listStudentsQuerySchema.parse({})).toMatchObject({
      filter: 'all',
      page: 1,
      pageSize: 25,
    });
    expect(
      listStudentsQuerySchema.parse({ filter: 'expiring', page: '3', q: ' 98 ' }),
    ).toMatchObject({
      filter: 'expiring',
      page: 3,
      q: '98',
    });
    expect(listStudentsQuerySchema.safeParse({ filter: 'unknown' }).success).toBe(false);
    expect(listStudentsQuerySchema.safeParse({ pageSize: '500' }).success).toBe(false);
  });

  it('occupancy needs exactly one of shift or plan', () => {
    expect(occupancyQuerySchema.safeParse({ shiftId: uuid }).success).toBe(true);
    expect(occupancyQuerySchema.safeParse({ planId: uuid, date: '2027-03-01' }).success).toBe(true);
    expect(occupancyQuerySchema.safeParse({}).success).toBe(false);
    expect(occupancyQuerySchema.safeParse({ shiftId: uuid, planId: uuid }).success).toBe(false);
  });
});
