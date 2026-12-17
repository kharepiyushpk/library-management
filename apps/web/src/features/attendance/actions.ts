'use server';

import { refresh } from 'next/cache';
import { formatRupees, type CheckInResult } from '@libms/shared';
import { getT } from '@/lib/i18n/server';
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
    const t = await getT();
    const seat = result.visit.seatLabel
      ? ` · ${t('seat {seat}', { seat: result.visit.seatLabel })}`
      : '';
    return {
      success: `${t('{name} checked in', { name })}${seat}.`,
      ...(result.duePaise > 0
        ? {
            warning: t(
              result.overdue
                ? '{amount} fee overdue: please collect it.'
                : '{amount} fee due: please collect it.',
              { amount: formatRupees(result.duePaise) },
            ),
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
    return { success: (await getT())('{name} checked out.', { name }) };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}
