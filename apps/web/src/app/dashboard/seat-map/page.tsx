import type { Metadata } from 'next';
import Link from 'next/link';
import { formatDate, formatShiftRange, todayInIndia } from '@libms/shared';
import { Card } from '@/components/ui/card';
import { OccupancyLegend, OccupancyRoom } from '@/features/students/occupancy-room';
import { getBranches, getShifts } from '@/lib/setup-data';
import { getOccupancy } from '@/lib/student-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Seat map · Library Management' };

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';
const select =
  'rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';

/** Who sits where, per shift and day. A taken seat opens its student. */
export default async function SeatMapPage({ searchParams }: PageProps<'/dashboard/seat-map'>) {
  const t = await getT();
  const params = await searchParams;
  const branches = (await getBranches()).filter((b) => b.isActive);
  if (branches.length === 0) {
    return (
      <Card title={t('Seat map')}>
        <p className="text-sm">
          {t('No branch yet.')}{' '}
          <Link href="/dashboard/setup" className="underline">
            {t('Set one up')}
          </Link>
          .
        </p>
      </Card>
    );
  }
  const branch = branches.find((b) => b.id === one(params.branch)) ?? branches[0]!;
  const shifts = (await getShifts(branch.id)).filter((s) => s.isActive);
  const shift = shifts.find((s) => s.id === one(params.shift)) ?? shifts[0];
  const today = todayInIndia();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(one(params.date)) ? one(params.date) : today;
  const occupancy = shift ? await getOccupancy(branch.id, shift.id, date) : null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">{t('Seat map')}</h1>
      <Card>
        <form action="/dashboard/seat-map" className="flex flex-wrap items-end gap-3">
          {branches.length > 1 ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t('Branch')}</span>
              <select name="branch" defaultValue={branch.id} className={select}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <input type="hidden" name="branch" value={branch.id} />
          )}
          {shifts.length > 0 && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t('Shift')}</span>
              <select name="shift" defaultValue={shift?.id} className={select}>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatShiftRange(s)})
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t('Date')}</span>
            <input type="date" name="date" defaultValue={date} className={select} />
          </label>
          <button
            type="submit"
            className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {t('Show')}
          </button>
        </form>
      </Card>

      {!shift && (
        <p className="text-sm">
          {t('This branch has no active shifts.')}{' '}
          <Link href={`/dashboard/branches/${branch.id}/shifts`} className="underline">
            {t('Add shifts')}
          </Link>
        </p>
      )}

      {occupancy && (
        <Card>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-sm">
              <strong>{occupancy.shift.name}</strong> ({formatShiftRange(occupancy.shift)}) ·{' '}
              {formatDate(occupancy.date)}
              {occupancy.date === today && ' (today)'}
            </p>
            <p className="flex flex-wrap gap-4 text-sm">
              <span>
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {occupancy.counts.free}
                </strong>{' '}
                free
              </span>
              <span>
                <strong className="text-rose-700 dark:text-rose-400">
                  {occupancy.counts.booked}
                </strong>{' '}
                booked
              </span>
              <span>
                <strong className="text-orange-700 dark:text-orange-400">
                  {occupancy.counts.expiring}
                </strong>{' '}
                ending soon
              </span>
              {occupancy.counts.unavailable > 0 && (
                <span>{occupancy.counts.unavailable} under repair</span>
              )}
            </p>
          </div>
          <div className="flex flex-col gap-6">
            {occupancy.floors.map((floor) => (
              <div key={floor.id} className="flex flex-col gap-2">
                <h2 className="text-sm font-medium">{floor.name}</h2>
                <OccupancyRoom floor={floor} />
              </div>
            ))}
            {occupancy.floors.length === 0 && (
              <p className="text-sm text-zinc-500">{t('No floors yet.')}</p>
            )}
          </div>
          <div className="mt-4">
            <OccupancyLegend />
          </div>
        </Card>
      )}
    </div>
  );
}
