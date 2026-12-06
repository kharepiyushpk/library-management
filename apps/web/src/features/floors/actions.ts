'use server';

import { refresh } from 'next/cache';
import {
  createFloorSchema,
  updateFloorSchema,
  type SeatStatus,
  type SeatType,
} from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { getAccessToken } from '@/lib/session';

/** What the seat map gets back from an action. */
export interface SeatActionResult {
  error?: string;
}

export async function createFloorAction(
  branchId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = createFloorSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    await apiFetch(`/branches/${branchId}/floors`, {
      method: 'POST',
      token: await getAccessToken(),
      body: parsed.data,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  refresh();
  return {
    success: `${parsed.data.name} added${parsed.data.fillSeats ? ` with ${parsed.data.rows * parsed.data.cols} seats` : ''}.`,
  };
}

export async function updateFloorAction(
  floorId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = updateFloorSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    await apiFetch(`/floors/${floorId}`, {
      method: 'PATCH',
      token: await getAccessToken(),
      body: parsed.data,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  refresh();
  return { success: 'Saved.' };
}

export async function deleteFloorAction(floorId: string): Promise<SeatActionResult> {
  return run((token) => apiFetch(`/floors/${floorId}`, { method: 'DELETE', token }));
}

export async function fillFloorAction(floorId: string): Promise<SeatActionResult> {
  return run((token) => apiFetch(`/floors/${floorId}/fill`, { method: 'POST', token, body: {} }));
}

export async function addSeatAction(
  floorId: string,
  row: number,
  col: number,
): Promise<SeatActionResult> {
  return run((token) =>
    apiFetch(`/floors/${floorId}/seats`, { method: 'POST', token, body: { row, col } }),
  );
}

export async function updateSeatsAction(
  floorId: string,
  seatIds: string[],
  changes: {
    label?: string;
    type?: SeatType;
    hasAc?: boolean;
    hasLocker?: boolean;
    status?: SeatStatus;
  },
): Promise<SeatActionResult> {
  return run((token) =>
    apiFetch(`/floors/${floorId}/seats`, { method: 'PATCH', token, body: { seatIds, ...changes } }),
  );
}

export async function removeSeatsAction(
  floorId: string,
  seatIds: string[],
): Promise<SeatActionResult> {
  return run((token) =>
    apiFetch(`/floors/${floorId}/seats/remove`, { method: 'POST', token, body: { seatIds } }),
  );
}

/** Calls the API with the user's token; refreshes the page on success. */
async function run(
  call: (token: string | undefined) => Promise<unknown>,
): Promise<SeatActionResult> {
  try {
    await call(await getAccessToken());
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  refresh();
  return {};
}
