'use client';

import { useTransition } from 'react';
import { formatShiftRange, shiftsOverlap, type Shift } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { deleteShiftAction, setShiftActiveAction } from './actions';
import { useT } from '@/lib/i18n/client';

function hours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function ShiftTable({ shifts, canEdit }: { shifts: Shift[]; canEdit: boolean }) {
  const t = useT();
  const [pending, startTransition] = useTransition();
  if (shifts.length === 0) return <p className="text-sm text-zinc-500">{t('No shifts yet.')}</p>;

  function run(call: () => Promise<{ error?: string }>) {
    startTransition(async () => {
      const result = await call();
      if (result.error) window.alert(result.error);
    });
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
          <tr>
            <th className="py-2 pr-4 font-medium">{t('Shift')}</th>
            <th className="py-2 pr-4 font-medium">{t('Time')}</th>
            <th className="py-2 pr-4 font-medium">{t('Length')}</th>
            <th
              className="py-2 pr-4 font-medium"
              title={t('A seat sold for one of these cannot be sold for the other')}
            >
              {t('Clashes with')}
            </th>
            <th className="py-2 pr-4 font-medium">{t('Status')}</th>
            {canEdit && <th className="py-2 font-medium">{t('Actions')}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {shifts.map((shift) => {
            const clashes = shifts.filter(
              (other) => other.id !== shift.id && shiftsOverlap(shift, other),
            );
            return (
              <tr key={shift.id} className={shift.isActive ? '' : 'text-zinc-400'}>
                <td className="py-3 pr-4 font-medium">{shift.name}</td>
                <td className="py-3 pr-4">{formatShiftRange(shift)}</td>
                <td className="py-3 pr-4">{hours(shift.durationMinutes)}</td>
                <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-400">
                  {clashes.map((other) => other.name).join(', ') || '—'}
                </td>
                <td className="py-3 pr-4">{shift.isActive ? 'On' : 'Off'}</td>
                {canEdit && (
                  <td className="flex gap-2 py-3">
                    <Button
                      type="button"
                      variant="secondary"
                      className="px-2 py-1 text-xs"
                      disabled={pending}
                      onClick={() => run(() => setShiftActiveAction(shift.id, !shift.isActive))}
                    >
                      {shift.isActive ? t('Switch off') : t('Switch on')}
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      className="px-2 py-1 text-xs"
                      disabled={pending}
                      onClick={() => {
                        if (window.confirm(`Delete the ${shift.name} shift?`))
                          run(() => deleteShiftAction(shift.id));
                      }}
                    >
                      {t('Delete')}
                    </Button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
