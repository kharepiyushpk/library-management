import { z } from 'zod';
import { ID_PROOF_TYPES, STUDENT_FILTERS, STUDENT_STATUSES } from '../constants/students.js';
import {
  booleanField,
  clearableText,
  dateField,
  emailField,
  idField,
  intField,
  birthDateField,
  personNameField,
  optionalText,
  phoneField,
  requiredPhoneField,
} from './common.js';

const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
const blankToNull = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

/** Only the last 4 characters of an ID number are kept (never a full Aadhaar number). */
const idLast4 = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9A-Z]{4}$/, 'Enter only the last 4 digits or letters');

export const bookingRequestSchema = z.object({
  planId: idField,
  seatId: idField,
  startDate: dateField,
});
export type BookingRequestInput = z.input<typeof bookingRequestSchema>;

export const createStudentSchema = z
  .object({
    branchId: idField,
    name: personNameField,
    phone: requiredPhoneField,
    whatsapp: phoneField,
    email: emailField,
    address: optionalText(300),
    guardianName: z.preprocess(blankToUndefined, personNameField.optional()),
    guardianPhone: phoneField,
    examGoal: optionalText(100),
    dateOfBirth: z.preprocess(blankToUndefined, birthDateField.optional()),
    idProofType: z.preprocess(blankToUndefined, z.enum(ID_PROOF_TYPES).optional()),
    idProofLast4: z.preprocess(blankToUndefined, idLast4.optional()),
    notes: optionalText(1000),
    joinedOn: z.preprocess(blankToUndefined, dateField.optional()),
    /** Book a seat straight away (admission with seat). */
    booking: bookingRequestSchema.optional(),
  })
  .refine((s) => !s.guardianPhone || s.guardianPhone !== s.phone, {
    message: "The guardian's mobile cannot be the student's own",
    path: ['guardianPhone'],
  });
export type CreateStudentInput = z.input<typeof createStudentSchema>;

export const updateStudentSchema = z
  .object({
    name: personNameField.optional(),
    phone: phoneField,
    whatsapp: z.preprocess(blankToNull, z.union([z.null(), phoneField])).optional(),
    email: z.preprocess(blankToNull, z.union([z.null(), emailField])).optional(),
    address: clearableText(300),
    guardianName: z.preprocess(blankToNull, personNameField.nullable().optional()),
    guardianPhone: z.preprocess(blankToNull, z.union([z.null(), phoneField])).optional(),
    examGoal: clearableText(100),
    dateOfBirth: z.preprocess(blankToNull, birthDateField.nullable().optional()),
    idProofType: z.preprocess(blankToNull, z.enum(ID_PROOF_TYPES).nullable().optional()),
    idProofLast4: z.preprocess(blankToNull, idLast4.nullable().optional()),
    notes: clearableText(1000),
    messagesOff: booleanField.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' });
export type UpdateStudentInput = z.input<typeof updateStudentSchema>;

/** Marking a student LEFT ends their seats; ACTIVE brings them back (without a seat). */
export const setStudentStatusSchema = z.object({ status: z.enum(STUDENT_STATUSES) });
export type SetStudentStatusInput = z.input<typeof setStudentStatusSchema>;

export const listStudentsQuerySchema = z.object({
  branchId: z.preprocess(blankToUndefined, idField.optional()),
  shiftId: z.preprocess(blankToUndefined, idField.optional()),
  filter: z.preprocess(blankToUndefined, z.enum(STUDENT_FILTERS).default('all')),
  /** Name, mobile number or admission number. */
  q: z.preprocess(blankToUndefined, z.string().trim().max(100).optional()),
  page: intField(1, 10_000, 'Page').default(1),
  pageSize: intField(1, 100, 'Page size').default(25),
});
export type ListStudentsQuery = z.input<typeof listStudentsQuerySchema>;
