import Link from 'next/link';
import { Suspense } from 'react';
import { NavForUser } from '@/components/layout/nav-for-user';
import { UserMenu } from '@/components/layout/user-menu';
import { WithLocale } from '@/lib/i18n/with-locale';

export default function DashboardLayout({ children }: LayoutProps<'/dashboard'>) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-4 border-b border-zinc-200 bg-white p-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:overflow-y-auto md:border-r md:border-b-0 dark:border-zinc-800 dark:bg-zinc-950 print:hidden">
        <Link href="/dashboard" className="flex items-center gap-2 px-3 text-base font-semibold">
          <span className="grid size-7 place-items-center rounded-md bg-zinc-900 text-xs font-bold text-white dark:bg-white dark:text-zinc-900">
            LM
          </span>
          Library Management
        </Link>
        <Suspense fallback={<NavPlaceholder />}>
          <WithLocale>
            <NavForUser />
          </WithLocale>
        </Suspense>
        <div className="md:mt-auto">
          <Suspense fallback={null}>
            <WithLocale>
              <UserMenu />
            </WithLocale>
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-zinc-50 p-4 sm:p-6 lg:p-8 dark:bg-black">
        <div className="mx-auto w-full max-w-6xl">
          <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
            <WithLocale>{children}</WithLocale>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

/** Grey rows where the menu goes while the session loads (the menu reads the URL, so it can't prerender). */
function NavPlaceholder() {
  return (
    <div className="hidden flex-col gap-2 px-3 md:flex" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="h-5 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
      ))}
    </div>
  );
}
