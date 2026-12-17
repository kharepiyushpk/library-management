export const LOCALES = ['en', 'hi'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** The chosen language, per device (a front-desk computer can stay in Hindi). */
export const LOCALE_COOKIE = 'lang';

/** Each language named in itself, for the switch. */
export const LOCALE_LABEL: Record<Locale, string> = { en: 'English', hi: 'हिन्दी' };

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
