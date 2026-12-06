import { z } from 'zod';
import { normalizeIndianPhone } from '../utils/phone.js';
import { parseTime } from '../utils/time.js';

/** Empty form fields arrive as "" — treat them as not given. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const emailField = z.preprocess(
  blankToUndefined,
  z.email('Enter a valid email address').trim().toLowerCase().max(254).optional(),
);

/** A 10-digit Indian mobile number (+91 / 0 prefixes and spaces allowed), normalised to 10 digits. */
const phoneValue = (message?: string) =>
  z
    .string(message)
    .trim()
    .transform((value, ctx) => {
      const phone = normalizeIndianPhone(value);
      if (!phone) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit mobile number' });
        return z.NEVER;
      }
      return phone;
    });

export const phoneField = z.preprocess(blankToUndefined, phoneValue().optional());

export const requiredPhoneField = z.preprocess(
  blankToUndefined,
  phoneValue('Enter the mobile number'),
);

export const passwordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const nameField = z.string().trim().min(2, 'Too short').max(100, 'Too long');

/** Optional text: "" or spaces become undefined (not given). */
export const optionalText = (max: number) =>
  z.preprocess(
    blankToUndefined,
    z.string().trim().max(max, `At most ${max} characters`).optional(),
  );

/** Text that a form can clear: "" becomes null. Absent stays undefined (unchanged). */
export const clearableText = (max: number) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().max(max, `At most ${max} characters`).nullable().optional(),
  );

/** A checkbox: true/false, or the strings a form sends ("on", "true", "false"). */
export const booleanField = z.preprocess((value) => {
  if (value === 'on' || value === 'true') return true;
  if (value === 'false' || value === 'off') return false;
  return value;
}, z.boolean());

/** A whole number; form strings are converted, "" counts as not given. */
export const intField = (min: number, max: number, label = 'Value') =>
  z.preprocess(
    (value) =>
      typeof value === 'string' ? (value.trim() === '' ? undefined : Number(value)) : value,
    z
      .number(`${label} must be a number`)
      .int(`${label} must be a whole number`)
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`),
  );

/** A 24-hour "HH:MM" time; parses to minutes from midnight. */
export const timeField = z
  .string('Enter a time')
  .trim()
  .transform((value, ctx) => {
    const minute = parseTime(value);
    if (minute === null) {
      ctx.addIssue({ code: 'custom', message: 'Enter a time like 06:00' });
      return z.NEVER;
    }
    return minute;
  });

/** A calendar date "YYYY-MM-DD". */
export const dateField = z.iso.date('Enter a valid date');

export const idField = z.uuid('Invalid id');

/** Money in paise, as the API takes it. */
export const paiseField = (label = 'Amount') =>
  z
    .number(`${label} must be a number`)
    .int(`${label} must be in whole paise`)
    .min(0, `${label} cannot be negative`)
    .max(1_000_000_000, `${label} is too large`); // ₹1 crore; the column is a 32-bit integer
