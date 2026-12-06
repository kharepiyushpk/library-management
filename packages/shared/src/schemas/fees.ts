import { z } from 'zod';
import { DUE_BUCKETS, PAYMENT_MODES } from '../constants/fees.js';
import { dateField, idField, intField, optionalText, paiseField } from './common.js';

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const positivePaise = (label: string) => paiseField(label).min(1, `${label} must be more than ₹0`);
const reason = z.string().trim().min(3, 'Give a short reason').max(200, 'Too long');

export const recordPaymentSchema = z.object({
  amountPaise: positivePaise('Amount'),
  mode: z.enum(PAYMENT_MODES),
  reference: optionalText(100),
  note: optionalText(300),
  /** Default today; a past date for money taken earlier. */
  paidOn: z.preprocess(blankToUndefined, dateField.optional()),
});
export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

/** A discount (or waiver) or a late fee added to an invoice. */
export const invoiceAdjustmentSchema = z.object({
  amountPaise: positivePaise('Amount'),
  reason,
});
export type InvoiceAdjustmentInput = z.input<typeof invoiceAdjustmentSchema>;

export const voidSchema = z.object({ reason });
export type VoidInput = z.input<typeof voidSchema>;

const page = intField(1, 10_000, 'Page').default(1);
const pageSize = intField(1, 100, 'Page size').default(25);
const branchFilter = z.preprocess(blankToUndefined, idField.optional());

export const duesQuerySchema = z.object({
  branchId: branchFilter,
  bucket: z.preprocess(blankToUndefined, z.enum(DUE_BUCKETS).default('overdue')),
  page,
  pageSize,
});
export type DuesQuery = z.input<typeof duesQuerySchema>;

export const paymentsQuerySchema = z
  .object({
    branchId: branchFilter,
    from: z.preprocess(blankToUndefined, dateField.optional()),
    to: z.preprocess(blankToUndefined, dateField.optional()),
    page,
    pageSize,
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: '"From" is after "to"',
    path: ['to'],
  });
export type PaymentsQuery = z.input<typeof paymentsQuerySchema>;

export const activityQuerySchema = z.object({ branchId: branchFilter, page, pageSize });
export type ActivityQuery = z.input<typeof activityQuerySchema>;

export const feeSettingsSchema = z.object({
  managerDiscountLimitPaise: paiseField('Manager discount limit'),
});
export type FeeSettingsInput = z.input<typeof feeSettingsSchema>;
