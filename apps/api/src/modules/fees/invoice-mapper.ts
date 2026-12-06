import {
  paymentState,
  type Invoice as InvoiceDto,
  type Payment as PaymentDto,
} from '@libms/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { fromDbDate } from '../../common/utils/dates.js';

/** What a payment row needs to be shown on its own (receipts, collection lists). */
export const PAYMENT_INCLUDE = {
  student: { select: { name: true, admissionNo: true } },
  invoice: { select: { invoiceNo: true } },
  receivedBy: { select: { name: true } },
} satisfies Prisma.PaymentInclude;

export type PaymentRow = Prisma.PaymentGetPayload<{
  include: typeof PAYMENT_INCLUDE;
}>;

export const INVOICE_INCLUDE = {
  lines: { orderBy: { createdAt: 'asc' } },
  payments: { include: PAYMENT_INCLUDE, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.InvoiceInclude;

export type InvoiceRow = Prisma.InvoiceGetPayload<{
  include: typeof INVOICE_INCLUDE;
}>;

export function toPayment(row: PaymentRow): PaymentDto {
  return {
    id: row.id,
    receiptNo: row.receiptNo,
    invoiceId: row.invoiceId,
    invoiceNo: row.invoice.invoiceNo,
    studentId: row.studentId,
    studentName: row.student.name,
    admissionNo: row.student.admissionNo,
    branchId: row.branchId,
    amountPaise: row.amountPaise,
    mode: row.mode,
    reference: row.reference,
    note: row.note,
    paidOn: fromDbDate(row.paidOn),
    receivedByName: row.receivedBy?.name ?? null,
    voided: row.voidedAt !== null,
    voidReason: row.voidReason,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toInvoice(row: InvoiceRow, today: string): InvoiceDto {
  const dueDate = fromDbDate(row.dueDate);
  return {
    id: row.id,
    invoiceNo: row.invoiceNo,
    branchId: row.branchId,
    studentId: row.studentId,
    bookingId: row.bookingId,
    issueDate: fromDbDate(row.issueDate),
    dueDate,
    totalPaise: row.totalPaise,
    paidPaise: row.paidPaise,
    duePaise: row.status === 'VOID' ? 0 : row.totalPaise - row.paidPaise,
    status: row.status,
    state: paymentState({ ...row, dueDate }, today),
    voidReason: row.voidReason,
    lines: row.lines.map((line) => ({
      id: line.id,
      kind: line.kind,
      description: line.description,
      amountPaise: line.amountPaise,
      createdAt: line.createdAt.toISOString(),
    })),
    payments: row.payments.map(toPayment),
  };
}
