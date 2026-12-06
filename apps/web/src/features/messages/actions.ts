'use server';

import { refresh } from 'next/cache';
import { messagingSettingsSchema, noticeSchema, type MessagesQueued } from '@libms/shared';
import { apiErrorMessage, apiFetch } from '@/lib/api';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { getAccessToken } from '@/lib/session';
import { settingsInput } from './form-input';

export async function saveMessagingSettingsAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = formValues(formData);
  const parsed = messagingSettingsSchema.safeParse(settingsInput(values));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    await apiFetch('/messages/settings', {
      method: 'PATCH',
      token: await getAccessToken(),
      body: parsed.data,
    });
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
  refresh();
  return { success: 'Settings saved.' };
}

export async function sendNoticeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData);
  const parsed = noticeSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };
  try {
    const result = await apiFetch<MessagesQueued>('/messages/notice', {
      method: 'POST',
      token: await getAccessToken(),
      body: parsed.data,
    });
    refresh();
    return {
      success:
        result.queued === 0
          ? 'No student matched, so nothing was sent.'
          : `Notice queued for ${result.queued} student${result.queued === 1 ? '' : 's'}${result.skipped ? ` (${result.skipped} turned messages off)` : ''}.`,
    };
  } catch (error) {
    return { error: apiErrorMessage(error), values };
  }
}

type Result = { error?: string; success?: string };

export async function runRemindersAction(): Promise<Result> {
  try {
    const result = await apiFetch<MessagesQueued>('/messages/reminders/run', {
      method: 'POST',
      token: await getAccessToken(),
    });
    refresh();
    return {
      success: result.queued
        ? `${result.queued} reminder${result.queued === 1 ? '' : 's'} queued.`
        : 'No reminder is due today (or they were already sent).',
    };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}

export async function remindInvoiceAction(invoiceId: string): Promise<Result> {
  try {
    await apiFetch(`/invoices/${invoiceId}/remind`, {
      method: 'POST',
      token: await getAccessToken(),
    });
    refresh();
    return { success: 'Reminder sent on WhatsApp.' };
  } catch (error) {
    return { error: apiErrorMessage(error) };
  }
}
