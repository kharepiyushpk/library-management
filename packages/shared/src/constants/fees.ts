export const PAYMENT_MODES = ['CASH', 'UPI', 'CARD', 'BANK', 'OTHER'] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const PAYMENT_MODE_LABEL: Record<PaymentMode, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  BANK: 'Bank transfer',
  OTHER: 'Other',
};

export const INVOICE_LINE_KINDS = [
  'PLAN',
  'ADMISSION_FEE',
  'SECURITY_DEPOSIT',
  'LOCKER_FEE',
  'LATE_FEE',
  'DISCOUNT',
  'OTHER',
] as const;
export type InvoiceLineKind = (typeof INVOICE_LINE_KINDS)[number];

export const INVOICE_LINE_LABEL: Record<InvoiceLineKind, string> = {
  PLAN: 'Plan fee',
  ADMISSION_FEE: 'Admission fee',
  SECURITY_DEPOSIT: 'Security deposit',
  LOCKER_FEE: 'Locker fee',
  LATE_FEE: 'Late fee',
  DISCOUNT: 'Discount',
  OTHER: 'Other charge',
};

export const INVOICE_STATUSES = ['OPEN', 'VOID'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** How an invoice stands, worked out from its amounts and due date. */
export const PAYMENT_STATES = ['PAID', 'PARTIAL', 'UNPAID', 'OVERDUE', 'VOID'] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];

export const PAYMENT_STATE_LABEL: Record<PaymentState, string> = {
  PAID: 'Paid',
  PARTIAL: 'Part paid',
  UNPAID: 'Unpaid',
  OVERDUE: 'Overdue',
  VOID: 'Void',
};

/** Dues list tabs. */
export const DUE_BUCKETS = ['overdue', 'today', 'week', 'all'] as const;
export type DueBucket = (typeof DUE_BUCKETS)[number];

export const DUE_BUCKET_LABEL: Record<DueBucket, string> = {
  overdue: 'Overdue',
  today: 'Due today',
  week: 'Due in 7 days',
  all: 'All dues',
};
