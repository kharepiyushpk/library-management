import { z } from 'zod';
import { SEAT_STATUSES, SEAT_TYPES } from '../constants/setup.js';
import { MAX_FLOOR_COLS, MAX_FLOOR_ROWS } from '../utils/seat-grid.js';
import { booleanField, idField, intField } from './common.js';

const floorName = z.string().trim().min(1, 'Enter a name').max(50, 'Too long');
const seatLabel = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]{1,10}$/, 'Use up to 10 letters, digits or -');
const seatPrefix = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9-]{0,5}$/, 'Use up to 5 letters, digits or -');

/** How new seats are numbered and set up when the grid is filled. */
const fillOptions = {
  seatPrefix: seatPrefix.default(''),
  startNumber: intField(1, 9999, 'Start number').default(1),
  seatType: z.enum(SEAT_TYPES).default('REGULAR'),
  hasAc: booleanField.default(false),
};

export const createFloorSchema = z.object({
  name: floorName,
  rows: intField(1, MAX_FLOOR_ROWS, 'Rows'),
  cols: intField(1, MAX_FLOOR_COLS, 'Seats per row'),
  /** Put a seat in every cell of the grid straight away. */
  fillSeats: booleanField.default(true),
  ...fillOptions,
});
export type CreateFloorInput = z.input<typeof createFloorSchema>;

export const updateFloorSchema = z
  .object({
    name: floorName.optional(),
    rows: intField(1, MAX_FLOOR_ROWS, 'Rows').optional(),
    cols: intField(1, MAX_FLOOR_COLS, 'Seats per row').optional(),
    sortOrder: intField(0, 999, 'Order').optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });
export type UpdateFloorInput = z.input<typeof updateFloorSchema>;

/** Puts a seat in every empty cell of the floor. Numbering goes on after the highest number unless startNumber is given. */
export const fillFloorSchema = z.object({
  ...fillOptions,
  startNumber: intField(1, 9999, 'Start number').optional(),
});
export type FillFloorInput = z.input<typeof fillFloorSchema>;

export const addSeatSchema = z.object({
  row: intField(0, MAX_FLOOR_ROWS - 1, 'Row'),
  col: intField(0, MAX_FLOOR_COLS - 1, 'Column'),
  /** Defaults to the next free number. */
  label: seatLabel.optional(),
  type: z.enum(SEAT_TYPES).default('REGULAR'),
  hasAc: booleanField.default(false),
  hasLocker: booleanField.default(false),
});
export type AddSeatInput = z.input<typeof addSeatSchema>;

const seatIds = z
  .array(idField)
  .min(1, 'Select at least one seat')
  .max(MAX_FLOOR_ROWS * MAX_FLOOR_COLS)
  .refine((ids) => new Set(ids).size === ids.length, 'Seat ids repeat');

/** Changes several seats of one floor at once. A label can only be set on a single seat. */
export const updateSeatsSchema = z
  .object({
    seatIds,
    label: seatLabel.optional(),
    type: z.enum(SEAT_TYPES).optional(),
    hasAc: booleanField.optional(),
    hasLocker: booleanField.optional(),
    status: z.enum(SEAT_STATUSES).optional(),
  })
  .refine((v) => v.label === undefined || v.seatIds.length === 1, {
    message: 'A seat number can only be changed one seat at a time',
    path: ['label'],
  })
  .refine(
    (v) => [v.label, v.type, v.hasAc, v.hasLocker, v.status].some((x) => x !== undefined),
    { message: 'Nothing to update' },
  );
export type UpdateSeatsInput = z.input<typeof updateSeatsSchema>;

export const removeSeatsSchema = z.object({ seatIds });
export type RemoveSeatsInput = z.input<typeof removeSeatsSchema>;
