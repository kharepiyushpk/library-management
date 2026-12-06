import type { Metadata } from 'next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { setBranchActiveAction } from '@/features/branches/actions';
import { BranchForm } from '@/features/branches/branch-form';
import { Holidays } from '@/features/branches/holidays';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranch, getHolidays } from '@/lib/setup-data';
import { formatTime12h, parseTime } from '@libms/shared';

export const metadata: Metadata = { title: 'Branch · Library Management' };

function hours(open: string | null, close: string | null, open24Hours: boolean): string {
  if (open24Hours) return 'Open 24 hours';
  if (!open || !close) return '—';
  return `${formatTime12h(parseTime(open)!)} – ${formatTime12h(parseTime(close)!)}`;
}

export default async function BranchDetailsPage({
  params,
}: PageProps<'/dashboard/branches/[branchId]'>) {
  const { branchId } = await params;
  const { user } = await requireSession();
  const [branch, holidays] = await Promise.all([getBranch(branchId), getHolidays(branchId)]);
  const isOwner = can.manageBranches(user.role);

  return (
    <div className="flex flex-col gap-6">
      {isOwner ? (
        <Card title="Branch details">
          <BranchForm branch={branch} />
        </Card>
      ) : (
        <Card title="Branch details">
          <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
            <dt className="text-zinc-500">Address</dt>
            <dd>
              {[branch.address, branch.city, branch.pincode].filter(Boolean).join(', ') || '—'}
            </dd>
            <dt className="text-zinc-500">Contact</dt>
            <dd>{[branch.phone, branch.email].filter(Boolean).join(' · ') || '—'}</dd>
            <dt className="text-zinc-500">Timings</dt>
            <dd>{hours(branch.openTime, branch.closeTime, branch.open24Hours)}</dd>
            <dt className="text-zinc-500">GSTIN</dt>
            <dd>{branch.gstin ?? '—'}</dd>
            <dt className="text-zinc-500">Rules</dt>
            <dd className="whitespace-pre-line">{branch.rules ?? '—'}</dd>
          </dl>
        </Card>
      )}

      <Card title="Holidays">
        <Holidays branchId={branch.id} holidays={holidays} canEdit={can.editLayout(user.role)} />
      </Card>

      {isOwner && (
        <Card title={branch.isActive ? 'Archive branch' : 'Archived'}>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            {branch.isActive
              ? 'An archived branch keeps its data but is marked closed. You can bring it back any time.'
              : 'This branch is archived.'}
          </p>
          <form action={setBranchActiveAction.bind(null, branch.id, !branch.isActive)}>
            <Button type="submit" variant={branch.isActive ? 'danger' : 'secondary'}>
              {branch.isActive ? 'Archive branch' : 'Restore branch'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
