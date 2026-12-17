import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';
import { AddPlanForm } from '@/features/plans/add-plan-form';
import { PlanTable } from '@/features/plans/plan-table';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getPlans, getShifts } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Plans & fees · Library Management' };

export default async function PlansPage({
  params,
}: PageProps<'/dashboard/branches/[branchId]/plans'>) {
  const t = await getT();
  const { branchId } = await params;
  const { user } = await requireSession();
  const [plans, shifts] = await Promise.all([getPlans(branchId), getShifts(branchId)]);
  const canEdit = can.setPrices(user.role);

  return (
    <div className="flex flex-col gap-6">
      <Card title={t('Plans')}>
        <PlanTable plans={plans} canEdit={canEdit} />
      </Card>
      {canEdit ? (
        <Card title={t('Add a plan')}>
          <AddPlanForm branchId={branchId} shifts={shifts} />
        </Card>
      ) : (
        <p className="text-sm text-zinc-500">{t('Only the owner can set plans and prices.')}</p>
      )}
    </div>
  );
}
