import { z } from 'zod';
import { normalizeIndianPhone } from '../utils/phone.js';

/** Empty form fields arrive as "" — treat them as not given. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const emailField = z.preprocess(
  blankToUndefined,
  z.email('Enter a valid email address').trim().toLowerCase().max(254).optional(),
);

export const phoneField = z.preprocess(
  blankToUndefined,
  z
    .string()
    .trim()
    .transform((value, ctx) => {
      const phone = normalizeIndianPhone(value);
      if (!phone) {
        ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit mobile number' });
        return z.NEVER;
      }
      return phone;
    })
    .optional(),
);

export const passwordField = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const nameField = z.string().trim().min(2, 'Too short').max(100, 'Too long');
