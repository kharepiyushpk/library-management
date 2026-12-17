import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';
import { AddFloorForm } from '@/features/floors/add-floor-form';
import { FloorSettingsForm } from '@/features/floors/floor-settings-form';
import { SeatMap } from '@/features/floors/seat-map';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getFloors } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Floors & seats · Library Management' };

export default async function FloorsPage({
  params,
}: PageProps<'/dashboard/branches/[branchId]/floors'>) {
  const t = await getT();
  const { branchId } = await params;
  const { user } = await requireSession();
  const floors = await getFloors(branchId);
  const canEdit = can.editLayout(user.role);

  return (
    <div className="flex flex-col gap-6">
      {floors.length === 0 && !canEdit && (
        <p className="text-sm text-zinc-500">{t('No floors set up yet.')}</p>
      )}
      {floors.map((floor) => (
        <Card key={floor.id} title={floor.name}>
          <div className="flex flex-col gap-5">
            {canEdit && <FloorSettingsForm floor={floor} />}
            <SeatMap floor={floor} canEdit={canEdit} />
          </div>
        </Card>
      ))}
      {canEdit && (
        <Card title={floors.length ? t('Add another floor or hall') : t('Add a floor or hall')}>
          <AddFloorForm
            branchId={branchId}
            suggestedName={floors.length ? `Floor ${floors.length + 1}` : t('Ground floor')}
          />
        </Card>
      )}
    </div>
  );
}
