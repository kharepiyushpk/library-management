import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { BranchForm } from '@/features/branches/branch-form';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Branches · Library Management' };

export default async function BranchesPage() {
  const t = await getT();
  const { user } = await requireSession();
  const branches = await getBranches();
  const isOwner = can.manageBranches(user.role);

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t('Branches')}</h1>
        {isOwner && (
          <Link
            href="/dashboard/setup"
            className="text-sm font-medium underline underline-offset-4"
          >
            {t('Open setup wizard')}
          </Link>
        )}
      </div>

      {branches.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {isOwner
              ? t(
                  'No branches yet. The setup wizard walks you through branch, seats, shifts and plans.',
                )
              : t(
                  'You are not assigned to any branch yet. Ask the owner to assign you on the Staff page.',
                )}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {branches.map((branch) => (
            <Link
              key={branch.id}
              href={`/dashboard/branches/${branch.id}`}
              className="rounded-lg border border-zinc-200 bg-white p-5 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">{branch.name}</h2>
                {!branch.isActive && <span className="text-xs text-zinc-500">{t('Archived')}</span>}
              </div>
              {branch.city && <p className="text-sm text-zinc-500">{branch.city}</p>}
              <p className="mt-3 text-sm text-zinc-700 dark:text-zinc-300">
                {t('{floors} floors · {seats} seats · {shifts} shifts · {plans} plans', branch.counts)}
              </p>
            </Link>
          ))}
        </div>
      )}

      {isOwner && (
        <Card title={t('Add a branch')}>
          <BranchForm />
        </Card>
      )}
    </div>
  );
}
