import { z } from 'zod';
import {
  booleanField,
  clearableText,
  dateField,
  emailField,
  nameField,
  optionalText,
  phoneField,
  timeField,
} from './common.js';

const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PINCODE_PATTERN = /^[1-9]\d{5}$/;

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
const blankToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

const gstin = z
  .string()
  .trim()
  .toUpperCase()
  .regex(GSTIN_PATTERN, 'Enter a valid 15-character GSTIN');
const pincode = z.string().trim().regex(PINCODE_PATTERN, 'Enter a valid 6-digit PIN code');

/** Opening hours: both times, or neither, unless the branch is open 24 hours. */
const hoursRule = (value: {
  openTime?: number | null;
  closeTime?: number | null;
  open24Hours?: boolean;
}) => value.open24Hours === true || (value.openTime == null) === (value.closeTime == null);
const hoursMessage = {
  message: 'Give both opening and closing time, or neither',
  path: ['closeTime'],
};

export const createBranchSchema = z
  .object({
    name: nameField,
    address: optionalText(300),
    city: optionalText(100),
    pincode: z.preprocess(blankToUndefined, pincode.optional()),
    phone: phoneField,
    email: emailField,
    gstin: z.preprocess(blankToUndefined, gstin.optional()),
    openTime: z.preprocess(blankToUndefined, timeField.optional()),
    closeTime: z.preprocess(blankToUndefined, timeField.optional()),
    open24Hours: booleanField.default(false),
    rules: optionalText(5000),
  })
  .refine(hoursRule, hoursMessage);
export type CreateBranchInput = z.input<typeof createBranchSchema>;

/** Every field optional; "" clears an optional field. */
export const updateBranchSchema = z
  .object({
    name: nameField.optional(),
    address: clearableText(300),
    city: clearableText(100),
    pincode: z.preprocess(blankToNull, pincode.nullable().optional()),
    phone: z.preprocess(blankToNull, z.union([z.null(), phoneField])).optional(),
    email: z.preprocess(blankToNull, z.union([z.null(), emailField])).optional(),
    gstin: z.preprocess(blankToNull, gstin.nullable().optional()),
    openTime: z.preprocess(blankToNull, timeField.nullable().optional()),
    closeTime: z.preprocess(blankToNull, timeField.nullable().optional()),
    open24Hours: booleanField.optional(),
    rules: clearableText(5000),
    isActive: booleanField.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' })
  .refine(
    (v) => v.openTime === undefined || v.closeTime === undefined || hoursRule(v),
    hoursMessage,
  );
export type UpdateBranchInput = z.input<typeof updateBranchSchema>;

export const createHolidaySchema = z.object({
  date: dateField,
  name: z.string().trim().min(2, 'Too short').max(100, 'Too long'),
});
export type CreateHolidayInput = z.input<typeof createHolidaySchema>;
