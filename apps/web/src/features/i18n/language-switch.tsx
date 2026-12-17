'use client';

import { useTransition } from 'react';
import { LOCALES, LOCALE_LABEL } from '@/lib/i18n/config';
import { useLocale, useT } from '@/lib/i18n/client';
import { setLanguageAction } from './actions';

/** English | हिन्दी, saved on this device. */
export function LanguageSwitch() {
  const current = useLocale();
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t('Language')} className="flex gap-1 text-xs">
      {LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          disabled={pending}
          aria-pressed={locale === current}
          onClick={() => start(() => setLanguageAction(locale))}
          className={`rounded px-2 py-1 transition-colors disabled:opacity-60 ${
            locale === current
              ? 'bg-zinc-900 font-medium text-white dark:bg-white dark:text-zinc-900'
              : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900'
          }`}
        >
          {LOCALE_LABEL[locale]}
        </button>
      ))}
    </div>
  );
}
