'use server';

import { refresh } from 'next/cache';
import { COMMON_SHIFTS, createShiftSchema } from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { getAccessToken } from '@/lib/session';

export async function createShiftAction(
  branchId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = createShiftSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    // Times go as "HH:MM"; the API parses them.
    await apiFetch(`/branches/${branchId}/shifts`, {
      method: 'POST',
      token: await getAccessToken(),
      body: values,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  refresh();
  return { success: `${parsed.data.name} added.` };
}

/** Adds the ticked presets (COMMON_SHIFTS) in one go. */
export async function addPresetShiftsAction(
  branchId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const picked = formData
    .getAll('preset')
    .map((value) => COMMON_SHIFTS.find((shift) => shift.name === value))
    .filter((shift) => shift !== undefined);
  if (picked.length === 0) return { error: 'Tick at least one shift.' };
  try {
    await apiFetch(`/branches/${branchId}/shifts/bulk`, {
      method: 'POST',
      token: await getAccessToken(),
      body: { shifts: picked },
    });
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  refresh();
  return { success: `${picked.length} shift${picked.length === 1 ? '' : 's'} added.` };
}

export async function setShiftActiveAction(
  id: string,
  isActive: boolean,
): Promise<{ error?: string }> {
  try {
    await apiFetch(`/shifts/${id}`, {
      method: 'PATCH',
      token: await getAccessToken(),
      body: { isActive },
    });
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  refresh();
  return {};
}

export async function deleteShiftAction(id: string): Promise<{ error?: string }> {
  try {
    await apiFetch(`/shifts/${id}`, { method: 'DELETE', token: await getAccessToken() });
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  refresh();
  return {};
}
