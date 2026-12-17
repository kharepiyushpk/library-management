'use server';

import { cookies } from 'next/headers';
import { refresh } from 'next/cache';
import { LOCALE_COOKIE, isLocale } from '@/lib/i18n/config';

/** Saves the language on this device for a year and redraws the page in it. */
export async function setLanguageAction(locale: string): Promise<void> {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
  refresh();
}
