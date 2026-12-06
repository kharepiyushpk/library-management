import { z } from 'zod';
import { emailField, nameField, passwordField, personNameField, phoneField } from './common.js';

const needEmailOrPhone = (value: { email?: string; phone?: string }) =>
  Boolean(value.email || value.phone);
const emailOrPhoneMessage = { message: 'Give an email or a mobile number', path: ['email'] };

export const signupSchema = z
  .object({
    libraryName: nameField,
    ownerName: personNameField,
    email: emailField,
    phone: phoneField,
    password: passwordField,
  })
  .refine(needEmailOrPhone, emailOrPhoneMessage);
export type SignupInput = z.input<typeof signupSchema>;

export const loginSchema = z.object({
  /** Email or mobile number. */
  identifier: z.string().trim().min(3, 'Enter your email or mobile number').max(254),
  password: z.string().min(1, 'Enter your password').max(128),
});
export type LoginInput = z.input<typeof loginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(10).max(512) });
export type RefreshInput = z.input<typeof refreshSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(128),
    newPassword: passwordField,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'New password must be different',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

export { needEmailOrPhone, emailOrPhoneMessage };
