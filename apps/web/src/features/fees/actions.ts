'use server';

import { refresh } from 'next/cache';
import {
  invoiceAdjustmentSchema,
  recordPaymentSchema,
  rupeesToPaise,
  voidSchema,
  type Payment,
} from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

type Result = { error?: string };

async function run<T>(
  work: (token: string | undefined) => Promise<T>,
): Promise<Result & { data?: T }> {
  try {
    const data = await work(await getAccessToken());
    refresh();
    return { data };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}

/** Rupees as typed ("800", "799.50") → paise, or an error message. */
function paiseOf(rupees: string): number | string {
  const paise = rupeesToPaise(rupees);
  if (paise === null) return 'Enter an amount like 800 or 799.50';
  if (paise === 0) return 'Enter an amount above ₹0';
  return paise;
}

export async function recordPaymentAction(
  invoiceId: string,
  input: { amount: string; mode: string; reference: string; paidOn: string; note: string },
): Promise<Result & { paymentId?: string }> {
  const amountPaise = paiseOf(input.amount);
  if (typeof amountPaise === 'string') return { error: amountPaise };
  const parsed = recordPaymentSchema.safeParse({ ...input, amountPaise });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? 'Check the payment details' };
  const result = await run((token) =>
    apiFetch<Payment>(`/invoices/${invoiceId}/payments`, {
      method: 'POST',
      token,
      body: parsed.data,
    }),
  );
  return { error: result.error, paymentId: result.data?.id };
}

export async function adjustInvoiceAction(
  invoiceId: string,
  kind: 'discount' | 'late-fee',
  input: { amount: string; reason: string },
): Promise<Result> {
  const amountPaise = paiseOf(input.amount);
  if (typeof amountPaise === 'string') return { error: amountPaise };
  const parsed = invoiceAdjustmentSchema.safeParse({ amountPaise, reason: input.reason });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? 'Check the amount and reason' };
  const { error } = await run((token) =>
    apiFetch(`/invoices/${invoiceId}/${kind}`, { method: 'POST', token, body: parsed.data }),
  );
  return { error };
}

export async function voidAction(
  what: 'invoices' | 'payments',
  id: string,
  reason: string,
): Promise<Result> {
  const parsed = voidSchema.safeParse({ reason });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? 'Give a reason' };
  const { error } = await run((token) =>
    apiFetch(`/${what}/${id}/void`, { method: 'POST', token, body: parsed.data }),
  );
  return { error };
}

export async function invoiceBookingAction(bookingId: string): Promise<Result> {
  const { error } = await run((token) =>
    apiFetch(`/bookings/${bookingId}/invoice`, { method: 'POST', token }),
  );
  return { error };
}

export async function saveDiscountLimitAction(
  rupees: string,
): Promise<Result & { success?: string }> {
  const paise = rupeesToPaise(rupees || '0');
  if (paise === null) return { error: 'Enter an amount like 500' };
  const { error } = await run((token) =>
    apiFetch('/fees/settings', {
      method: 'PATCH',
      token,
      body: { managerDiscountLimitPaise: paise },
    }),
  );
  return error ? { error } : { success: 'Saved.' };
}
