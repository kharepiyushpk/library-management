import { z } from 'zod';
import {
  MAX_REMINDER_DAYS,
  MESSAGE_KINDS,
  MESSAGE_LANGUAGES,
  MESSAGE_STATUSES,
  NOTICE_AUDIENCES,
  NOTICE_MAX_LENGTH,
  EARLIEST_SEND_HOUR,
  LATEST_SEND_HOUR,
} from '../constants/messages.js';
import { booleanField, idField, intField } from './common.js';

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/**
 * A list of days, e.g. "3, 1, 0" from a form or [3, 1, 0] from the API. Repeats are dropped and the
 * list is sorted largest first.
 */
const daysList = (min: number, label: string) =>
  z.preprocess(
    (value) =>
      typeof value === 'string'
        ? value
            .split(/[\s,]+/)
            .filter(Boolean)
            .map((part) => (/^\d+$/.test(part) ? Number(part) : part))
        : value,
    z
      .array(
        z
          .number(`${label}: use whole numbers of days, like 3, 1`)
          .int(`${label}: use whole numbers of days`)
          .min(min, `${label}: at least ${min}`)
          .max(MAX_REMINDER_DAYS, `${label}: at most ${MAX_REMINDER_DAYS} days`),
        `${label}: use whole numbers of days, like 3, 1`,
      )
      .max(5, `${label}: at most 5 reminders`)
      .transform((days) => [...new Set(days)].sort((a, b) => b - a)),
  );

export const messagingSettingsSchema = z.object({
  remindersOn: booleanField,
  language: z.enum(MESSAGE_LANGUAGES, 'Pick a language'),
  sendHour: intField(EARLIEST_SEND_HOUR, LATEST_SEND_HOUR, 'Send time'),
  feeDaysBefore: daysList(0, 'Days before the due date'),
  feeDaysAfter: daysList(1, 'Days after the due date'),
  expiryDaysBefore: daysList(1, 'Days before a plan ends'),
  welcomeOn: booleanField,
  receiptOn: booleanField,
});
export type MessagingSettingsInput = z.input<typeof messagingSettingsSchema>;

export const noticeSchema = z
  .object({
    branchId: idField,
    audience: z.enum(NOTICE_AUDIENCES, 'Pick who gets the notice'),
    shiftId: z.preprocess(blankToUndefined, idField.optional()),
    text: z
      .string('Write the notice')
      .trim()
      .min(5, 'Write at least a few words')
      .max(NOTICE_MAX_LENGTH, `At most ${NOTICE_MAX_LENGTH} characters`)
      // WhatsApp template values cannot hold new lines, tabs or 4+ spaces in a row.
      .transform((text) => text.replace(/\s+/g, ' ')),
  })
  .refine((notice) => notice.audience !== 'shift' || notice.shiftId, {
    message: 'Pick the shift',
    path: ['shiftId'],
  });
export type NoticeInput = z.input<typeof noticeSchema>;

const page = intField(1, 10_000, 'Page').default(1);
const pageSize = intField(1, 100, 'Page size').default(25);

export const messagesQuerySchema = z.object({
  branchId: z.preprocess(blankToUndefined, idField.optional()),
  status: z.preprocess(blankToUndefined, z.enum(MESSAGE_STATUSES).optional()),
  kind: z.preprocess(blankToUndefined, z.enum(MESSAGE_KINDS).optional()),
  studentId: z.preprocess(blankToUndefined, idField.optional()),
  page,
  pageSize,
});
export type MessagesQuery = z.input<typeof messagesQuerySchema>;
