import { z } from 'zod';
import { MAX_REPORT_DAYS } from '../constants/reports.js';
import { daysBetween } from '../utils/dates.js';
import { dateField, idField } from './common.js';

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
const optionalDate = z.preprocess(blankToUndefined, dateField.optional());

/**
 * Report filters. Period reports use from–to (default: this month so far); one-day reports use
 * `to` as the day (default today).
 */
export const reportQuerySchema = z
  .object({
    branchId: z.preprocess(blankToUndefined, idField.optional()),
    from: optionalDate,
    to: optionalDate,
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: '"From" is after "to"',
    path: ['to'],
  })
  .refine((q) => !q.from || !q.to || daysBetween(q.from, q.to) < MAX_REPORT_DAYS, {
    message: `Pick at most ${MAX_REPORT_DAYS} days`,
    path: ['from'],
  });
export type ReportQuery = z.input<typeof reportQuerySchema>;

/** The Excel import form: which branch the students join, and whether to only check the file. */
export const studentImportSchema = z.object({
  branchId: idField,
  dryRun: z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean()).default(false),
});
export type StudentImportInput = z.input<typeof studentImportSchema>;

export const adminLibraryStatusSchema = z.object({
  status: z.enum(['TRIAL', 'ACTIVE', 'SUSPENDED']),
});
export type AdminLibraryStatusInput = z.input<typeof adminLibraryStatusSchema>;
