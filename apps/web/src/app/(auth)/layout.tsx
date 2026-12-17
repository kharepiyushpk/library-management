import Link from 'next/link';
import { Suspense } from 'react';
import { LanguageSwitch } from '@/features/i18n/language-switch';
import { WithLocale } from '@/lib/i18n/with-locale';

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-black">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 block text-center text-lg font-semibold">
          Library Management
        </Link>
        <Suspense
          fallback={
            <div className="h-80 animate-pulse rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950" />
          }
        >
          <WithLocale>
            <div className="rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950">
              {children}
            </div>
            <div className="mt-4 flex justify-center">
              <LanguageSwitch />
            </div>
          </WithLocale>
        </Suspense>
      </div>
    </main>
  );
}
