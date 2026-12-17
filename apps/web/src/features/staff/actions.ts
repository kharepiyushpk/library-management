'use server';

import { refresh } from 'next/cache';
import { createStaffSchema, resetStaffPasswordSchema } from '@libms/shared';
import { ApiError, apiFetch } from '@/lib/api';
import { getT } from '@/lib/i18n/server';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { getAccessToken } from '@/lib/session';

export async function createStaffAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ['password']);
  // Branch ticks repeat the name, so read them all; send them only if the form showed branches.
  const branchIds = formData.has('$branches')
    ? formData.getAll('branchIds').map(String)
    : undefined;
  const parsed = createStaffSchema.safeParse({ ...formValues(formData), branchIds });
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  try {
    await apiFetch('/staff', { method: 'POST', token: await getAccessToken(), body: parsed.data });
  } catch (error) {
    return { error: messageOf(error), values };
  }
  refresh();
  return { success: (await getT())('{name} can now log in.', { name: parsed.data.name }) };
}

export async function setStaffBranchesAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const branchIds = formData.getAll('branchIds').map(String);
  try {
    await apiFetch(`/staff/${id}/branches`, {
      method: 'PATCH',
      token: await getAccessToken(),
      body: { branchIds },
    });
  } catch (error) {
    return { error: messageOf(error) };
  }
  refresh();
  return { success: 'Saved' };
}

export async function setStaffActiveAction(id: string, isActive: boolean): Promise<void> {
  await apiFetch(`/staff/${id}`, {
    method: 'PATCH',
    token: await getAccessToken(),
    body: { isActive },
  });
  refresh();
}

export async function resetStaffPasswordAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = resetStaffPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  try {
    await apiFetch(`/staff/${id}/reset-password`, {
      method: 'POST',
      token: await getAccessToken(),
      body: parsed.data,
    });
  } catch (error) {
    return { error: messageOf(error) };
  }
  return { success: 'Password reset. Share the new password with them.' };
}

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
