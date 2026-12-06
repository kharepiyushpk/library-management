import { z } from 'zod';
import { ASSIGNABLE_STAFF_ROLES } from '../constants/roles.js';
import { emailField, nameField, passwordField, phoneField } from './common.js';
import { emailOrPhoneMessage, needEmailOrPhone } from './auth.js';

export const createStaffSchema = z
  .object({
    name: nameField,
    email: emailField,
    phone: phoneField,
    role: z.enum(ASSIGNABLE_STAFF_ROLES),
    password: passwordField,
  })
  .refine(needEmailOrPhone, emailOrPhoneMessage);
export type CreateStaffInput = z.input<typeof createStaffSchema>;

export const updateStaffSchema = z
  .object({
    name: nameField.optional(),
    role: z.enum(ASSIGNABLE_STAFF_ROLES).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateStaffInput = z.input<typeof updateStaffSchema>;

export const resetStaffPasswordSchema = z.object({ newPassword: passwordField });
export type ResetStaffPasswordInput = z.input<typeof resetStaffPasswordSchema>;
