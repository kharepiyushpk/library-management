import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type {
  ActivityPage,
  DuePage,
  FeeSettings,
  PaymentPage,
  Receipt,
  StudentFees,
} from '@libms/shared';
import { ApiError, apiFetch } from './api';
import { requireSession } from './session';

async function load<T>(path: string): Promise<T> {
  const { token } = await requireSession();
  try {
    return await apiFetch<T>(path, { token });
  } catch (error) {
    if (error instanceof ApiError && [403, 404].includes(error.status)) notFound();
    throw error;
  }
}

function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const getStudentFees = cache((studentId: string) =>
  load<StudentFees>(`/students/${studentId}/fees`),
);
export const getDues = cache((branchId: string, bucket: string, page: number) =>
  load<DuePage>(`/dues${qs({ branchId, bucket, page })}`),
);
export const getPayments = cache((branchId: string, from: string, to: string, page: number) =>
  load<PaymentPage>(`/payments${qs({ branchId, from, to, page })}`),
);
export const getReceipt = cache((paymentId: string) =>
  load<Receipt>(`/payments/${paymentId}/receipt`),
);
export const getActivity = cache((branchId: string, page: number) =>
  load<ActivityPage>(`/activity${qs({ branchId, page })}`),
);
export const getFeeSettings = cache(() => load<FeeSettings>('/fees/settings'));
