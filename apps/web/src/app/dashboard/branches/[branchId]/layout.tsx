import Link from 'next/link';
import { BranchNav } from '@/features/branches/branch-nav';
import { getBranch } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export default async function BranchLayout({
  children,
  params,
}: LayoutProps<'/dashboard/branches/[branchId]'>) {
  const { branchId } = await params;
  const [branch, t] = await Promise.all([getBranch(branchId), getT()]);
  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div>
        <Link href="/dashboard/branches" className="text-sm text-zinc-500 hover:underline">
          ← {t('Branches')}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">
          {branch.name}
          {!branch.isActive && (
            <span className="ml-2 align-middle text-sm font-normal text-zinc-500">{t('Archived')}</span>
          )}
        </h1>
        <p className="text-sm text-zinc-500">
          {t('{floors} floors · {seats} seats · {shifts} shifts · {plans} plans', branch.counts)}
        </p>
      </div>
      <BranchNav branchId={branch.id} />
      {children}
    </div>
  );
}
