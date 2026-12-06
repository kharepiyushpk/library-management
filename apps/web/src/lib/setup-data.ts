import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { BranchSummary, Floor, Holiday, Plan, Shift } from '@libms/shared';
import { ApiError, apiFetch } from './api';
import { requireSession } from './session';

/**
 * GET from the API as the signed-in user. A branch that does not exist, or that the user is not
 * assigned to (404/403), shows the not-found page (forbidden() is still experimental in Next.js).
 */
async function load<T>(path: string): Promise<T> {
  const { token } = await requireSession();
  try {
    return await apiFetch<T>(path, { token });
  } catch (error) {
    if (error instanceof ApiError && [400, 403, 404].includes(error.status)) notFound();
    throw error;
  }
}

export const getBranches = cache(() => load<BranchSummary[]>('/branches'));
export const getBranch = cache((id: string) => load<BranchSummary>(`/branches/${id}`));
export const getFloors = cache((branchId: string) => load<Floor[]>(`/branches/${branchId}/floors`));
export const getShifts = cache((branchId: string) => load<Shift[]>(`/branches/${branchId}/shifts`));
export const getPlans = cache((branchId: string) => load<Plan[]>(`/branches/${branchId}/plans`));
export const getHolidays = cache((branchId: string) =>
  load<Holiday[]>(`/branches/${branchId}/holidays`),
);
