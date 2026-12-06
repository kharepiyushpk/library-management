'use server';

import { redirect } from 'next/navigation';
import { changePasswordSchema, loginSchema, signupSchema } from '@libms/shared';
import type { AuthResponse, AuthTokens } from '@libms/shared';
import { ApiError, apiFetch } from '@/lib/api';
import { fieldErrorsOf, formValues, type FormState } from '@/lib/form-state';
import { clearAuthCookies, getAccessToken, getRefreshToken, setAuthCookies } from '@/lib/session';

const PASSWORD_FIELDS = ['password', 'currentPassword', 'newPassword'];

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, PASSWORD_FIELDS);
  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  try {
    const res = await apiFetch<AuthResponse>('/auth/signup', { method: 'POST', body: parsed.data });
    await setAuthCookies(res.tokens);
  } catch (error) {
    return { error: messageOf(error), values };
  }
  redirect('/dashboard');
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, PASSWORD_FIELDS);
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values };

  try {
    const res = await apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: parsed.data });
    await setAuthCookies(res.tokens);
  } catch (error) {
    return { error: messageOf(error), values };
  }
  redirect('/dashboard');
}

export async function logoutAction(): Promise<void> {
  const refreshToken = await getRefreshToken();
  if (refreshToken) {
    await apiFetch('/auth/logout', { method: 'POST', body: { refreshToken } }).catch(
      () => undefined,
    );
  }
  await clearAuthCookies();
  redirect('/login');
}

export async function changePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  try {
    const token = await getAccessToken();
    const tokens = await apiFetch<AuthTokens>('/auth/change-password', {
      method: 'POST',
      token,
      body: parsed.data,
    });
    await setAuthCookies(tokens);
  } catch (error) {
    return { error: messageOf(error) };
  }
  return { success: 'Password changed. Other devices have been signed out.' };
}

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
