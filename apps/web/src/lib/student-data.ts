import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { ListStudentsQuery, Occupancy, Student, StudentPage } from '@libms/shared';
import { ApiError, apiFetch } from './api';
import { requireSession } from './session';

/** GET as the signed-in user; a student or branch the user cannot reach shows the not-found page. */
async function load<T>(path: string): Promise<T> {
  const { token } = await requireSession();
  try {
    return await apiFetch<T>(path, { token });
  } catch (error) {
    if (error instanceof ApiError && [403, 404].includes(error.status)) notFound();
    throw error;
  }
}

function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const getStudents = cache((query: ListStudentsQuery) =>
  load<StudentPage>(
    `/students${queryString(query as Record<string, string | number | undefined>)}`,
  ),
);
export const getStudent = cache((id: string) => load<Student>(`/students/${id}`));
export const getOccupancy = cache((branchId: string, shiftId: string, date?: string) =>
  load<Occupancy>(`/branches/${branchId}/occupancy${queryString({ shiftId, date })}`),
);
