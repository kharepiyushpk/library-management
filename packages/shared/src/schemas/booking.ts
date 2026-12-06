import { z } from 'zod';
import { dateField, idField } from './common.js';

/** Moves a booking to another seat from `fromDate` (default today) to its end. */
export const changeSeatSchema = z.object({
  seatId: idField,
  fromDate: dateField.optional(),
});
export type ChangeSeatInput = z.input<typeof changeSeatSchema>;

/** Two students exchange seats from `fromDate` (default today). */
export const swapSeatsSchema = z.object({
  otherBookingId: idField,
  fromDate: dateField.optional(),
});
export type SwapSeatsInput = z.input<typeof swapSeatsSchema>;

/** Stops a booking early: the seat is free from the day after `endDate`. */
export const endBookingSchema = z.object({ endDate: dateField });
export type EndBookingInput = z.input<typeof endBookingSchema>;

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/** One shift on one day; or, with a plan, its shift over the whole period the plan covers from `date`. */
export const occupancyQuerySchema = z
  .object({
    shiftId: z.preprocess(blankToUndefined, idField.optional()),
    planId: z.preprocess(blankToUndefined, idField.optional()),
    date: z.preprocess(blankToUndefined, dateField.optional()),
  })
  .refine((v) => Boolean(v.shiftId) !== Boolean(v.planId), {
    message: 'Give a shift or a plan',
    path: ['shiftId'],
  });
export type OccupancyQuery = z.input<typeof occupancyQuerySchema>;
