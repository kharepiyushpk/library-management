'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  createBranchSchema,
  createHolidaySchema,
  updateBranchSchema,
  type Branch,
} from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { getAccessToken } from '@/lib/session';

/** Creates a branch, then opens the setup wizard (from the wizard) or the branch page. */
export async function createBranchAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = createBranchSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  let branch: Branch;
  try {
    // The API parses the same form values with the same schema.
    branch = await apiFetch<Branch>('/branches', {
      method: 'POST',
      token: await getAccessToken(),
      body: values,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  redirect(
    formData.get('$next') === 'setup'
      ? `/dashboard/setup?branch=${branch.id}&step=floors`
      : `/dashboard/branches/${branch.id}`,
  );
}

export async function updateBranchAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = updateBranchSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    await apiFetch(`/branches/${id}`, {
      method: 'PATCH',
      token: await getAccessToken(),
      body: values,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  refresh();
  return { success: 'Saved.' };
}

export async function setBranchActiveAction(id: string, isActive: boolean): Promise<void> {
  await apiFetch(`/branches/${id}`, {
    method: 'PATCH',
    token: await getAccessToken(),
    body: { isActive },
  });
  refresh();
}

export async function addHolidayAction(
  branchId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = createHolidaySchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    await apiFetch(`/branches/${branchId}/holidays`, {
      method: 'POST',
      token: await getAccessToken(),
      body: parsed.data,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  refresh();
  return {};
}

export async function removeHolidayAction(id: string): Promise<void> {
  await apiFetch(`/holidays/${id}`, { method: 'DELETE', token: await getAccessToken() });
  refresh();
}
