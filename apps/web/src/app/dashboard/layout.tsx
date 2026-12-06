import Link from 'next/link';
import { Suspense } from 'react';
import { DashboardNav } from '@/components/layout/dashboard-nav';
import { UserMenu } from '@/components/layout/user-menu';

export default function DashboardLayout({ children }: LayoutProps<'/dashboard'>) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-4 border-b border-zinc-200 p-4 md:w-60 md:border-r md:border-b-0 dark:border-zinc-800">
        <Link href="/dashboard" className="px-3 text-base font-semibold">
          Library Management
        </Link>
        <DashboardNav />
        <div className="md:mt-auto">
          <Suspense fallback={null}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>
      <main className="flex-1 bg-zinc-50 p-6 dark:bg-black">
        <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}
