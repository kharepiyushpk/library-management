'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  bookingRequestSchema,
  createStudentSchema,
  updateStudentSchema,
  type Booking,
  type Occupancy,
  type Student,
  type StudentStatus,
} from '@libms/shared';
import { getT } from '@/lib/i18n/server';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { getAccessToken } from '@/lib/session';

/** Fields of the admission and edit forms, as the API names them. */
const STUDENT_FIELDS = [
  'name',
  'phone',
  'whatsapp',
  'email',
  'address',
  'guardianName',
  'guardianPhone',
  'examGoal',
  'dateOfBirth',
  'idProofType',
  'idProofLast4',
  'notes',
] as const;

export interface AdmissionState extends FormState {
  /** Set once the student is saved; the form then uploads the files and opens the profile. */
  studentId?: string;
}

export async function createStudentAction(
  _prev: AdmissionState,
  formData: FormData,
): Promise<AdmissionState> {
  const values = formValues(formData);
  const body: Record<string, unknown> = { branchId: values.branchId, joinedOn: values.joinedOn };
  for (const field of STUDENT_FIELDS) body[field] = values[field];
  if (values.seatId)
    body.booking = { planId: values.planId, seatId: values.seatId, startDate: values.startDate };

  const parsed = createStudentSchema.safeParse(body);
  if (!parsed.success) return { fieldErrors: flatten(fieldErrorsOf(parsed.error)), values };
  if (values.planId && !values.seatId) {
    return {
      fieldErrors: { seatId: ['Pick a free seat on the map, or choose "No seat yet"'] },
      values,
    };
  }

  try {
    const student = await apiFetch<Student>('/students', {
      method: 'POST',
      token: await getAccessToken(),
      body: parsed.data,
    });
    return {
      studentId: student.id,
      success: (await getT())('{name} admitted as #{no}.', {
        name: student.name,
        no: student.admissionNo,
      }),
    };
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
}

/** Booking errors arrive under "booking"; show them next to the seat picker. */
function flatten(errors: Record<string, string[] | undefined>) {
  if (errors.booking) errors.seatId = errors.booking;
  return errors;
}

export async function updateStudentAction(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const body: Record<string, unknown> = {};
  for (const field of STUDENT_FIELDS) body[field] = values[field] ?? '';
  body.messagesOff = values.messagesOff ?? 'false';
  const parsed = updateStudentSchema.safeParse(body);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    await apiFetch(`/students/${id}`, {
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

/**
 * Seats for the pickers. With a plan: free over the whole period the plan would cover (admission,
 * booking). With a shift: who sits where that day (seat change, swap).
 */
export async function occupancyAction(
  branchId: string,
  by: { planId: string } | { shiftId: string },
  date: string,
): Promise<{ occupancy?: Occupancy; error?: string }> {
  try {
    const query = new URLSearchParams({ ...by, date });
    const occupancy = await apiFetch<Occupancy>(`/branches/${branchId}/occupancy?${query}`, {
      token: await getAccessToken(),
    });
    return { occupancy };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}

type Result = { error?: string };

async function run(work: (token: string | undefined) => Promise<unknown>): Promise<Result> {
  try {
    await work(await getAccessToken());
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  refresh();
  return {};
}

export async function bookSeatAction(
  studentId: string,
  request: { planId: string; seatId: string; startDate: string },
): Promise<Result> {
  const parsed = bookingRequestSchema.safeParse(request);
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? 'Pick a plan, a seat and a start date' };
  return run((token) =>
    apiFetch<Booking>(`/students/${studentId}/bookings`, {
      method: 'POST',
      token,
      body: parsed.data,
    }),
  );
}

export async function changeSeatAction(
  bookingId: string,
  seatId: string,
  fromDate: string,
): Promise<Result> {
  return run((token) =>
    apiFetch(`/bookings/${bookingId}/change-seat`, {
      method: 'POST',
      token,
      body: { seatId, fromDate: fromDate || undefined },
    }),
  );
}

export async function swapSeatsAction(
  bookingId: string,
  otherBookingId: string,
  fromDate: string,
): Promise<Result> {
  return run((token) =>
    apiFetch(`/bookings/${bookingId}/swap`, {
      method: 'POST',
      token,
      body: { otherBookingId, fromDate: fromDate || undefined },
    }),
  );
}

export async function endBookingAction(bookingId: string, endDate: string): Promise<Result> {
  return run((token) =>
    apiFetch(`/bookings/${bookingId}/end`, { method: 'POST', token, body: { endDate } }),
  );
}

export async function cancelBookingAction(bookingId: string): Promise<Result> {
  return run((token) => apiFetch(`/bookings/${bookingId}/cancel`, { method: 'POST', token }));
}

export async function setStudentStatusAction(id: string, status: StudentStatus): Promise<Result> {
  return run((token) =>
    apiFetch(`/students/${id}/status`, { method: 'POST', token, body: { status } }),
  );
}

export async function removeStudentFileAction(
  id: string,
  kind: 'photo' | 'id-proof',
): Promise<Result> {
  return run((token) => apiFetch(`/students/${id}/${kind}`, { method: 'DELETE', token }));
}

export async function deleteStudentAction(id: string): Promise<Result> {
  try {
    await apiFetch(`/students/${id}`, { method: 'DELETE', token: await getAccessToken() });
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
  redirect('/dashboard/students');
}
