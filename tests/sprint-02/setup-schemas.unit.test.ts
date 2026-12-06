import {
  createBranchSchema,
  createFloorSchema,
  createPlanSchema,
  createShiftsSchema,
  updateBranchSchema,
  updateSeatsSchema,
} from '@libms/shared';

const uuid = '0b9f3c1e-8d2a-4c7b-9e1f-2a3b4c5d6e7f';

describe('Sprint 2 · setup schemas', () => {
  it('branch: optional fields, GSTIN, PIN code and opening hours', () => {
    const ok = createBranchSchema.parse({
      name: 'Main Branch',
      address: '',
      gstin: '27aapfu0939f1zv',
      pincode: '452001',
      openTime: '06:00',
      closeTime: '23:00',
      open24Hours: 'false',
    });
    expect(ok).toMatchObject({
      gstin: '27AAPFU0939F1ZV',
      openTime: 360,
      closeTime: 1380,
      open24Hours: false,
    });
    expect(ok.address).toBeUndefined();

    expect(createBranchSchema.safeParse({ name: 'B', gstin: 'XYZ' }).success).toBe(false);
    expect(createBranchSchema.safeParse({ name: 'Branch', pincode: '012345' }).success).toBe(false);
    expect(createBranchSchema.safeParse({ name: 'Branch', openTime: '06:00' }).success).toBe(false);
    expect(
      createBranchSchema.safeParse({ name: 'Branch', openTime: '06:00', open24Hours: true })
        .success,
    ).toBe(true);
  });

  it('branch update: blank clears a field, nothing at all is refused', () => {
    expect(updateBranchSchema.parse({ address: '', gstin: '' })).toMatchObject({
      address: null,
      gstin: null,
    });
    expect(updateBranchSchema.safeParse({}).success).toBe(false);
  });

  it('floor: grid size limits and form strings', () => {
    const floor = createFloorSchema.parse({ name: 'Hall A', rows: '5', cols: '8', hasAc: 'on' });
    expect(floor).toMatchObject({
      rows: 5,
      cols: 8,
      fillSeats: true,
      hasAc: true,
      startNumber: 1,
      seatPrefix: '',
    });
    expect(createFloorSchema.safeParse({ name: 'X', rows: 0, cols: 5 }).success).toBe(false);
    expect(createFloorSchema.safeParse({ name: 'X', rows: 51, cols: 5 }).success).toBe(false);
    expect(
      createFloorSchema.safeParse({ name: 'X', rows: 2, cols: 2, seatPrefix: 'A B' }).success,
    ).toBe(false);
  });

  it('seats: a number can only be set one seat at a time', () => {
    expect(updateSeatsSchema.safeParse({ seatIds: [uuid], label: 'A1' }).success).toBe(true);
    expect(
      updateSeatsSchema.safeParse({
        seatIds: [uuid, '1b9f3c1e-8d2a-4c7b-9e1f-2a3b4c5d6e7f'],
        label: 'A1',
      }).success,
    ).toBe(false);
    expect(updateSeatsSchema.safeParse({ seatIds: [uuid] }).success).toBe(false);
    expect(updateSeatsSchema.safeParse({ seatIds: [uuid, uuid], hasAc: true }).success).toBe(false);
  });

  it('shifts: times parse to minutes and names must differ', () => {
    const parsed = createShiftsSchema.parse({
      shifts: [{ name: 'Night', startTime: '22:00', endTime: '06:00' }],
    });
    expect(parsed.shifts[0]).toMatchObject({ startTime: 1320, endTime: 360 });
    expect(
      createShiftsSchema.safeParse({
        shifts: [
          { name: 'Morning', startTime: '06:00', endTime: '12:00' },
          { name: 'morning', startTime: '07:00', endTime: '12:00' },
        ],
      }).success,
    ).toBe(false);
    expect(
      createShiftsSchema.safeParse({ shifts: [{ name: 'X', startTime: '6am', endTime: '12:00' }] })
        .success,
    ).toBe(false);
  });

  it('plans: paise amounts and duration limits', () => {
    const plan = createPlanSchema.parse({
      name: 'Morning monthly',
      shiftId: uuid,
      durationUnit: 'MONTH',
      durationCount: 1,
      pricePaise: 80_000,
    });
    expect(plan).toMatchObject({
      admissionFeePaise: 0,
      securityDepositPaise: 0,
      lockerFeePaise: 0,
    });
    const base = { name: 'P', shiftId: uuid, durationUnit: 'MONTH', durationCount: 1 };
    expect(createPlanSchema.safeParse({ ...base, pricePaise: -1 }).success).toBe(false);
    expect(createPlanSchema.safeParse({ ...base, pricePaise: 10.5 }).success).toBe(false);
    expect(
      createPlanSchema.safeParse({ ...base, pricePaise: 100, durationCount: 25 }).success,
    ).toBe(false);
    expect(
      createPlanSchema.safeParse({
        ...base,
        pricePaise: 100,
        durationUnit: 'DAY',
        durationCount: 30,
      }).success,
    ).toBe(true);
  });
});
