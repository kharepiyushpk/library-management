import { z } from 'zod';
import { dateField, idField } from './common.js';

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const attendanceCheckSchema = z.object({ studentId: idField });
export type AttendanceCheckInput = z.input<typeof attendanceCheckSchema>;

export const attendanceDayQuerySchema = z.object({
  branchId: idField,
  date: z.preprocess(blankToUndefined, dateField.optional()),
});
export type AttendanceDayQuery = z.input<typeof attendanceDayQuerySchema>;

export const studentAttendanceQuerySchema = z.object({
  /** "YYYY-MM"; default this month. */
  month: z.preprocess(
    blankToUndefined,
    z
      .string()
      .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2026-12')
      .optional(),
  ),
});
export type StudentAttendanceQuery = z.input<typeof studentAttendanceQuerySchema>;

export const dashboardQuerySchema = z.object({
  branchId: z.preprocess(blankToUndefined, idField.optional()),
});
export type DashboardQuery = z.input<typeof dashboardQuerySchema>;
