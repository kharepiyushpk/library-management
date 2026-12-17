import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';
import { AddShiftForm, ShiftPresetsForm } from '@/features/shifts/shift-forms';
import { ShiftTable } from '@/features/shifts/shift-table';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getShifts } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Shifts · Library Management' };

export default async function ShiftsPage({
  params,
}: PageProps<'/dashboard/branches/[branchId]/shifts'>) {
  const t = await getT();
  const { branchId } = await params;
  const { user } = await requireSession();
  const shifts = await getShifts(branchId);
  const canEdit = can.editLayout(user.role);

  return (
    <div className="flex flex-col gap-6">
      <Card title={t('Shifts')}>
        <ShiftTable shifts={shifts} canEdit={canEdit} />
      </Card>
      {canEdit && (
        <>
          <Card title={t('Common shifts')}>
            <ShiftPresetsForm
              branchId={branchId}
              existingNames={shifts.map((shift) => shift.name)}
            />
          </Card>
          <Card title={t('Custom shift')}>
            <AddShiftForm branchId={branchId} />
          </Card>
        </>
      )}
    </div>
  );
}
