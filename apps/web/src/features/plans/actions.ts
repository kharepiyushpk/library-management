'use server';

import { refresh } from 'next/cache';
import { createPlanSchema, rupeesToPaise, type Shift } from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { getAccessToken } from '@/lib/session';

/** Form fields in rupees and the API fields (paise) they become. */
const MONEY_FIELDS = {
  price: 'pricePaise',
  admissionFee: 'admissionFeePaise',
  securityDeposit: 'securityDepositPaise',
  lockerFee: 'lockerFeePaise',
} as const;

export async function createPlanAction(
  branchId: string,
  shifts: Pick<Shift, 'id' | 'name'>[],
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const fieldErrors: Record<string, string[]> = {};
  const body: Record<string, unknown> = {
    shiftId: values.shiftId,
    durationUnit: values.durationUnit,
    durationCount: values.durationCount,
  };

  for (const [field, apiField] of Object.entries(MONEY_FIELDS)) {
    const raw = values[field]?.trim() ?? '';
    if (raw === '') {
      if (field === 'price') fieldErrors.price = ['Enter the price'];
      continue;
    }
    const paise = rupeesToPaise(raw);
    if (paise === null) fieldErrors[field] = ['Enter an amount like 800 or 799.50'];
    else body[apiField] = paise;
  }

  // No name given: "Morning · 3 months".
  const count = Number(values.durationCount);
  const unit = values.durationUnit === 'DAY' ? 'day' : 'month';
  const shiftName = shifts.find((shift) => shift.id === values.shiftId)?.name ?? 'Plan';
  body.name = values.name?.trim() || `${shiftName} · ${count} ${unit}${count === 1 ? '' : 's'}`;

  const parsed = createPlanSchema.safeParse(body);
  if (!parsed.success || Object.keys(fieldErrors).length > 0) {
    const schemaErrors = parsed.success ? {} : fieldErrorsOf(parsed.error);
    // Show paise errors on the rupee inputs.
    for (const [field, apiField] of Object.entries(MONEY_FIELDS)) {
      if (schemaErrors[apiField]) fieldErrors[field] ??= schemaErrors[apiField];
      delete schemaErrors[apiField];
    }
    return { fieldErrors: { ...schemaErrors, ...fieldErrors }, values };
  }

  try {
    await apiFetch(`/branches/${branchId}/plans`, {
      method: 'POST',
      token: await getAccessToken(),
      body: parsed.data,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  refresh();
  return { success: `${parsed.data.name} added.` };
}

export async function updatePlanPriceAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const paise = rupeesToPaise(String(formData.get('price') ?? ''));
  if (paise === null) return { error: 'Enter an amount like 800' };
  try {
    await apiFetch(`/plans/${id}`, {
      method: 'PATCH',
      token: await getAccessToken(),
      body: { pricePaise: paise },
    });
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  refresh();
  return { success: 'Saved' };
}

export async function setPlanActiveAction(
  id: string,
  isActive: boolean,
): Promise<{ error?: string }> {
  try {
    await apiFetch(`/plans/${id}`, {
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

export async function deletePlanAction(id: string): Promise<{ error?: string }> {
  try {
    await apiFetch(`/plans/${id}`, { method: 'DELETE', token: await getAccessToken() });
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  refresh();
  return {};
}
