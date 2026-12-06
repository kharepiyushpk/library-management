'use server';

import { refresh } from 'next/cache';
import { formatRupees, type CheckInResult } from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export type CheckResult = { error?: string; success?: string; warning?: string };

export async function checkInAction(studentId: string, name: string): Promise<CheckResult> {
  try {
    const result = await apiFetch<CheckInResult>('/attendance/check-in', {
      method: 'POST',
      token: await getAccessToken(),
      body: { studentId },
    });
    refresh();
    const seat = result.visit.seatLabel ? ` · seat ${result.visit.seatLabel}` : '';
    return {
      success: `${name} checked in${seat}.`,
      ...(result.duePaise > 0
        ? {
            warning: `${formatRupees(result.duePaise)} fee ${result.overdue ? 'overdue' : 'due'}: please collect it.`,
          }
        : {}),
    };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}

export async function checkOutAction(studentId: string, name: string): Promise<CheckResult> {
  try {
    await apiFetch('/attendance/check-out', {
      method: 'POST',
      token: await getAccessToken(),
      body: { studentId },
    });
    refresh();
    return { success: `${name} checked out.` };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}
