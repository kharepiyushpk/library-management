import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { ROLE_LABEL, can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';

export const metadata: Metadata = { title: 'Overview · Library Management' };

const STATUS_LABEL = { TRIAL: 'Free trial', ACTIVE: 'Active', SUSPENDED: 'Suspended' } as const;

export default async function DashboardPage() {
  const { user, library } = await requireSession();
  const branches = await getBranches();
  const seats = branches.reduce((sum, branch) => sum + branch.counts.seats, 0);
  const incomplete = branches.filter(
    (b) => b.isActive && (b.counts.seats === 0 || b.counts.shifts === 0 || b.counts.plans === 0),
  );
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {library.name} · {ROLE_LABEL[user.role]} · {STATUS_LABEL[library.status]}
        </p>
      </div>
      {branches.length === 0 ? (
        <Card title="Set up your library">
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
            {can.manageBranches(user.role)
              ? 'Add your branch, its seats, shifts and plans. It takes about 10 minutes.'
              : 'You are not assigned to any branch yet. Ask the owner to assign you on the Staff page.'}
          </p>
          {can.manageBranches(user.role) && (
            <Link
              href="/dashboard/setup"
              className="inline-flex rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900"
            >
              Start setup
            </Link>
          )}
        </Card>
      ) : (
        <Card title="Your library">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            {branches.length} branch{branches.length === 1 ? '' : 'es'} · {seats} seats
          </p>
          {incomplete.length > 0 && can.editLayout(user.role) && (
            <ul className="mt-3 flex flex-col gap-1 text-sm">
              {incomplete.map((branch) => (
                <li key={branch.id}>
                  {branch.name} still needs{' '}
                  {[
                    branch.counts.seats === 0 && 'seats',
                    branch.counts.shifts === 0 && 'shifts',
                    branch.counts.plans === 0 && 'plans',
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  {' · '}
                  <Link
                    href={`/dashboard/setup?branch=${branch.id}&step=floors`}
                    className="font-medium underline underline-offset-4"
                  >
                    continue setup
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
      <Card title="Coming next">
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
          <li>Admit students and allot seats (Sprint 3)</li>
          <li>Record fees and see dues (Sprint 4)</li>
        </ul>
      </Card>
    </div>
  );
}
