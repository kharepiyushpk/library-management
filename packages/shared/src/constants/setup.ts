export const SEAT_TYPES = ['REGULAR', 'CABIN'] as const;
export type SeatType = (typeof SEAT_TYPES)[number];

export const SEAT_STATUSES = ['ACTIVE', 'UNDER_REPAIR'] as const;
export type SeatStatus = (typeof SEAT_STATUSES)[number];

export const PLAN_DURATION_UNITS = ['DAY', 'MONTH'] as const;
export type PlanDurationUnit = (typeof PLAN_DURATION_UNITS)[number];

/** Shifts most self-study libraries run; the setup wizard offers them as one-click presets. */
export const COMMON_SHIFTS = [
  { name: 'Morning', startTime: '06:00', endTime: '12:00' },
  { name: 'Afternoon', startTime: '12:00', endTime: '18:00' },
  { name: 'Evening', startTime: '18:00', endTime: '23:00' },
  { name: 'Full day', startTime: '06:00', endTime: '23:00' },
  { name: '24 hours', startTime: '00:00', endTime: '00:00' },
] as const;
