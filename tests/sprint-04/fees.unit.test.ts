import {
  daysOverdue,
  dueBucketRange,
  duesQuerySchema,
  formatInvoiceNo,
  formatReceiptNo,
  invoiceAdjustmentSchema,
  paymentState,
  paymentsQuerySchema,
  recordPaymentSchema,
  voidSchema,
} from '@libms/shared';

const invoice = (paidPaise: number, dueDate = '2026-12-10', status: 'OPEN' | 'VOID' = 'OPEN') => ({
  status,
  totalPaise: 100_000,
  paidPaise,
  dueDate,
});

describe('Sprint 4 · fee helpers', () => {
  it('numbers invoices and receipts with padding', () => {
    expect(formatInvoiceNo(42)).toBe('INV-0042');
    expect(formatInvoiceNo(12345)).toBe('INV-12345');
    expect(formatReceiptNo(7)).toBe('R-0007');
  });

  it('works out the payment state', () => {
    const today = '2026-12-06';
    expect(paymentState(invoice(0), today)).toBe('UNPAID');
    expect(paymentState(invoice(40_000), today)).toBe('PARTIAL');
    expect(paymentState(invoice(100_000), today)).toBe('PAID');
    expect(paymentState(invoice(100_000, '2026-11-01'), today)).toBe('PAID');
    expect(paymentState(invoice(40_000, '2026-12-05'), today)).toBe('OVERDUE');
    // Due today is not overdue yet.
    expect(paymentState(invoice(0, today), today)).toBe('UNPAID');
    expect(paymentState(invoice(0, '2026-11-01', 'VOID'), today)).toBe('VOID');
  });

  it('counts days overdue, never below zero', () => {
    expect(daysOverdue('2026-12-01', '2026-12-06')).toBe(5);
    expect(daysOverdue('2026-12-10', '2026-12-06')).toBe(0);
  });

  it('maps each dues tab to a due-date range', () => {
    const today = '2026-12-31';
    expect(dueBucketRange('overdue', today)).toEqual({ to: '2026-12-30' });
    expect(dueBucketRange('today', today)).toEqual({ from: today, to: today });
    expect(dueBucketRange('week', today)).toEqual({ from: today, to: '2027-01-07' });
    expect(dueBucketRange('all', today)).toEqual({});
  });
});

describe('Sprint 4 · fee schemas', () => {
  it('needs a positive amount and a known mode for a payment', () => {
    expect(recordPaymentSchema.safeParse({ amountPaise: 50_000, mode: 'UPI' }).success).toBe(true);
    expect(recordPaymentSchema.safeParse({ amountPaise: 0, mode: 'CASH' }).success).toBe(false);
    expect(recordPaymentSchema.safeParse({ amountPaise: 100, mode: 'CHEQUE' }).success).toBe(false);
    const parsed = recordPaymentSchema.parse({ amountPaise: 100, mode: 'CASH', paidOn: '' });
    expect(parsed.paidOn).toBeUndefined();
  });

  it('needs a reason for discounts, late fees and voids', () => {
    expect(invoiceAdjustmentSchema.safeParse({ amountPaise: 100, reason: 'ok' }).success).toBe(
      false,
    );
    expect(
      invoiceAdjustmentSchema.safeParse({ amountPaise: 100, reason: 'Sibling discount' }).success,
    ).toBe(true);
    expect(voidSchema.safeParse({ reason: '   ' }).success).toBe(false);
  });

  it('defaults the dues tab and checks collection date order', () => {
    expect(duesQuerySchema.parse({}).bucket).toBe('overdue');
    expect(duesQuerySchema.safeParse({ bucket: 'month' }).success).toBe(false);
    expect(paymentsQuerySchema.safeParse({ from: '2026-12-06', to: '2026-12-01' }).success).toBe(
      false,
    );
    expect(paymentsQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-06' }).success).toBe(
      true,
    );
  });
});
