import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from './config';
import { translator, type T } from './translate';

/** The language of this request (reads a cookie, so only inside a Suspense boundary). */
export const getLocale = cache(async (): Promise<Locale> => {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
});

/** `t` for server components. */
export async function getT(): Promise<T> {
  return translator(await getLocale());
}
