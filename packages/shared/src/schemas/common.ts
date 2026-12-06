import { z } from 'zod';
import { normalizeIndianPhone } from '../utils/phone.js';
import { todayInIndia } from '../utils/dates.js';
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

/** A new password: 8+ characters with at least one letter and one number. */
export const passwordField = z
  .string('Enter a password')
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/\p{L}/u, 'Password needs at least one letter')
  .regex(/\d/, 'Password needs at least one number');

/** A name of a place or thing (library, branch). */
export const nameField = z
  .string('Enter a name')
  .trim()
  .min(2, 'Too short: at least 2 characters')
  .max(100, 'Too long: at most 100 characters');

/** A person's name: letters (any script, e.g. Hindi), spaces, dots, apostrophes and hyphens. */
export const personNameField = nameField
  .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u, 'Use letters only (no numbers or symbols)')
  .transform((name) => name.replace(/\s+/g, ' '));

/** A date of birth: in the past, for an age between 5 and 100. */
export const birthDateField = z.iso
  .date('Enter a valid date')
  .refine((date) => date <= addYears(todayInIndia(), -5), 'Must be at least 5 years ago')
  .refine(
    (date) => date >= addYears(todayInIndia(), -100),
    'Check the year: more than 100 years ago',
  );

function addYears(date: string, years: number): string {
  return `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;
}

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
