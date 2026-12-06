import type { DueBucket, PaymentState } from '../constants/fees.js';
import { addDays, daysBetween } from './dates.js';

/** 42 → "INV-0042"; numbers run per library. */
export const formatInvoiceNo = (n: number) => `INV-${String(n).padStart(4, '0')}`;
/** 42 → "R-0042". */
export const formatReceiptNo = (n: number) => `R-${String(n).padStart(4, '0')}`;

/** Paid, part paid, unpaid or overdue (past the due date with money left). */
export function paymentState(
  invoice: { status: 'OPEN' | 'VOID'; totalPaise: number; paidPaise: number; dueDate: string },
  today: string,
): PaymentState {
  if (invoice.status === 'VOID') return 'VOID';
  if (invoice.paidPaise >= invoice.totalPaise) return 'PAID';
  if (invoice.dueDate < today) return 'OVERDUE';
  return invoice.paidPaise > 0 ? 'PARTIAL' : 'UNPAID';
}

/** Days past the due date (0 when not yet due). */
export const daysOverdue = (dueDate: string, today: string) =>
  Math.max(0, daysBetween(dueDate, today));

/** The due-date range a dues tab covers, both ends included; undefined = open-ended. */
export function dueBucketRange(bucket: DueBucket, today: string): { from?: string; to?: string } {
  switch (bucket) {
    case 'overdue':
      return { to: addDays(today, -1) };
    case 'today':
      return { from: today, to: today };
    case 'week':
      return { from: today, to: addDays(today, 7) };
    case 'all':
      return {};
  }
}
