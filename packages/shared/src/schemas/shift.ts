import { z } from 'zod';
import { booleanField, intField, timeField } from './common.js';

const shiftName = z.string().trim().min(1, 'Enter a name').max(50, 'Too long');

/** Times are "HH:MM" (24-hour). An end at or before the start runs past midnight; equal times mean 24 hours. */
export const createShiftSchema = z.object({
  name: shiftName,
  startTime: timeField,
  endTime: timeField,
  sortOrder: intField(0, 999, 'Order').optional(),
});
export type CreateShiftInput = z.input<typeof createShiftSchema>;

export const createShiftsSchema = z.object({
  shifts: z
    .array(createShiftSchema)
    .min(1, 'Pick at least one shift')
    .max(20)
    .refine(
      (shifts) => new Set(shifts.map((s) => s.name.toLowerCase())).size === shifts.length,
      'Shift names repeat',
    ),
});
export type CreateShiftsInput = z.input<typeof createShiftsSchema>;

export const updateShiftSchema = z
  .object({
    name: shiftName.optional(),
    startTime: timeField.optional(),
    endTime: timeField.optional(),
    sortOrder: intField(0, 999, 'Order').optional(),
    isActive: booleanField.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });
export type UpdateShiftInput = z.input<typeof updateShiftSchema>;
