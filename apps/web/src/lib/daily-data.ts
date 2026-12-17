import 'server-only';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import type {
  AdminLibrary,
  AttendanceDay,
  Dashboard,
  MessagePage,
  MessagingSettings,
  Report,
  ReportKind,
  StudentAttendance,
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

export const getDashboard = cache((branchId: string) =>
  load<Dashboard>(`/dashboard${qs({ branchId })}`),
);
export const getAttendanceDay = cache((branchId: string, date: string) =>
  load<AttendanceDay>(`/attendance${qs({ branchId, date })}`),
);
export const getStudentAttendance = cache((studentId: string, month: string) =>
  load<StudentAttendance>(`/students/${studentId}/attendance${qs({ month })}`),
);
export const getMessages = cache(
  (branchId: string, status: string, kind: string, page: number, studentId = '') =>
    load<MessagePage>(`/messages${qs({ branchId, status, kind, page, studentId })}`),
);
export const getMessagingSettings = cache(() => load<MessagingSettings>('/messages/settings'));

export const getReport = cache(
  (kind: ReportKind, branchId: string, from: string, to: string) =>
    load<Report>(`/reports/${kind}${qs({ branchId, from, to })}`),
);
export const getAdminLibraries = cache(() => load<AdminLibrary[]>('/admin/libraries'));
