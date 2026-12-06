import { z } from 'zod';
import { ASSIGNABLE_STAFF_ROLES } from '../constants/roles.js';
import { emailField, idField, passwordField, personNameField, phoneField } from './common.js';
import { emailOrPhoneMessage, needEmailOrPhone } from './auth.js';

export const createStaffSchema = z
  .object({
    name: personNameField,
    email: emailField,
    phone: phoneField,
    role: z.enum(ASSIGNABLE_STAFF_ROLES),
    password: passwordField,
    /** Branches they work at. Left out: the only branch, if the library has exactly one. */
    branchIds: z.array(idField).max(100).optional(),
  })
  .refine(needEmailOrPhone, emailOrPhoneMessage);
export type CreateStaffInput = z.input<typeof createStaffSchema>;

export const updateStaffSchema = z
  .object({
    name: personNameField.optional(),
    role: z.enum(ASSIGNABLE_STAFF_ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateStaffInput = z.input<typeof updateStaffSchema>;

export const resetStaffPasswordSchema = z.object({ newPassword: passwordField });
export type ResetStaffPasswordInput = z.input<typeof resetStaffPasswordSchema>;

/** Replaces the branches a manager or staff member works at. */
export const setStaffBranchesSchema = z.object({
  branchIds: z
    .array(idField)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Branch ids repeat'),
});
export type SetStaffBranchesInput = z.input<typeof setStaffBranchesSchema>;
