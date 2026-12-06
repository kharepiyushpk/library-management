import Link from 'next/link';
import { BranchNav } from '@/features/branches/branch-nav';
import { getBranch } from '@/lib/setup-data';

export default async function BranchLayout({
  children,
  params,
}: LayoutProps<'/dashboard/branches/[branchId]'>) {
  const { branchId } = await params;
  const branch = await getBranch(branchId);
  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div>
        <Link href="/dashboard/branches" className="text-sm text-zinc-500 hover:underline">
          ← Branches
        </Link>
        <h1 className="mt-1 text-2xl font-semibold">
          {branch.name}
          {!branch.isActive && (
            <span className="ml-2 align-middle text-sm font-normal text-zinc-500">Archived</span>
          )}
        </h1>
        <p className="text-sm text-zinc-500">
          {branch.counts.floors} floors · {branch.counts.seats} seats · {branch.counts.shifts}{' '}
          shifts · {branch.counts.plans} plans
        </p>
      </div>
      <BranchNav branchId={branch.id} />
      {children}
    </div>
  );
}
