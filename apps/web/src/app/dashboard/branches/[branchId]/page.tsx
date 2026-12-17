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
import { getT } from '@/lib/i18n/server';
import type { T } from '@/lib/i18n/translate';

export const metadata: Metadata = { title: 'Branch · Library Management' };

function hours(open: string | null, close: string | null, open24Hours: boolean, t: T): string {
  if (open24Hours) return t('Open 24 hours');
  if (!open || !close) return '—';
  return `${formatTime12h(parseTime(open)!)} – ${formatTime12h(parseTime(close)!)}`;
}

export default async function BranchDetailsPage({
  params,
}: PageProps<'/dashboard/branches/[branchId]'>) {
  const t = await getT();
  const { branchId } = await params;
  const { user } = await requireSession();
  const [branch, holidays] = await Promise.all([getBranch(branchId), getHolidays(branchId)]);
  const isOwner = can.manageBranches(user.role);

  return (
    <div className="flex flex-col gap-6">
      {isOwner ? (
        <Card title={t('Branch details')}>
          <BranchForm branch={branch} />
        </Card>
      ) : (
        <Card title={t('Branch details')}>
          <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
            <dt className="text-zinc-500">{t('Address')}</dt>
            <dd>
              {[branch.address, branch.city, branch.pincode].filter(Boolean).join(', ') || '—'}
            </dd>
            <dt className="text-zinc-500">{t('Contact')}</dt>
            <dd>{[branch.phone, branch.email].filter(Boolean).join(' · ') || '—'}</dd>
            <dt className="text-zinc-500">{t('Timings')}</dt>
            <dd>{hours(branch.openTime, branch.closeTime, branch.open24Hours, t)}</dd>
            <dt className="text-zinc-500">GSTIN</dt>
            <dd>{branch.gstin ?? '—'}</dd>
            <dt className="text-zinc-500">{t('Rules')}</dt>
            <dd className="whitespace-pre-line">{branch.rules ?? '—'}</dd>
          </dl>
        </Card>
      )}

      <Card title={t('Holidays')}>
        <Holidays branchId={branch.id} holidays={holidays} canEdit={can.editLayout(user.role)} />
      </Card>

      {isOwner && (
        <Card title={branch.isActive ? t('Archive branch') : t('Archived')}>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            {branch.isActive
              ? t(
                  'An archived branch keeps its data but is marked closed. You can bring it back any time.',
                )
              : t('This branch is archived.')}
          </p>
          <form action={setBranchActiveAction.bind(null, branch.id, !branch.isActive)}>
            <Button type="submit" variant={branch.isActive ? 'danger' : 'secondary'}>
              {branch.isActive ? t('Archive branch') : t('Restore branch')}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
