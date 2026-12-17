import type { ReactNode } from 'react';
import { I18nProvider } from './client';
import { getLocale } from './server';

/** Wraps a part of the page so its client components can use `useT` (place inside a Suspense). */
export async function WithLocale({ children }: { children: ReactNode }) {
  return <I18nProvider locale={await getLocale()}>{children}</I18nProvider>;
}
