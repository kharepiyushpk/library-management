'use client';

import Link from 'next/link';
import {
  cellKey,
  formatDate,
  type Occupancy,
  type OccupancySeat,
  type Seat,
  type SeatState,
} from '@libms/shared';
import { SeatGlyph, SeatPatterns, type DeskTone } from '../floors/seat-glyph';
import { useT } from '@/lib/i18n/client';
import type { T } from '@/lib/i18n/translate';

type OccupancyFloor = Occupancy['floors'][number];

const TONE: Record<SeatState, DeskTone> = {
  FREE: 'free',
  BOOKED: 'booked',
  EXPIRING: 'expiring',
  UNAVAILABLE: 'repair',
};

export function describeSeat(seat: OccupancySeat, t: T): string {
  if (seat.state === 'UNAVAILABLE') return t('{seat}: under repair', { seat: seat.label });
  if (seat.state === 'FREE') return t('{seat}: free', { seat: seat.label });
  const who = seat.bookings
    .map((b) =>
      t('{name} (#{no}), {shift}, till {date}', {
        name: b.studentName,
        no: b.admissionNo,
        shift: b.shiftName,
        date: formatDate(b.endDate),
      }),
    )
    .join('; ');
  return `${seat.label}: ${seat.state === 'EXPIRING' ? t('ending soon') : t('booked')} · ${who}`;
}

/**
 * One floor drawn like the room, each desk coloured by who sits there.
 * With onPick (seat picker), free seats are buttons. Without it (live map), a taken seat links to its student.
 */
export function OccupancyRoom({
  floor,
  selectedSeatId,
  onPick,
  canPick = (seat) => seat.state === 'FREE',
}: {
  floor: OccupancyFloor;
  selectedSeatId?: string;
  onPick?: (seat: OccupancySeat) => void;
  /** Which seats the picker offers; free ones by default. */
  canPick?: (seat: OccupancySeat) => boolean;
}) {
  const t = useT();
  const byCell = new Map(floor.seats.map((seat) => [cellKey(seat), seat]));
  return (
    <div className="overflow-x-auto pb-2">
      <div className="w-max rounded-lg border-[6px] border-zinc-400 bg-stone-100 p-4 dark:border-zinc-600 dark:bg-stone-900">
        <SeatPatterns />
        <div
          className="grid gap-x-0 gap-y-5"
          style={{ gridTemplateColumns: `repeat(${floor.cols}, 4rem)` }}
          aria-label={t('{floor} seats', { floor: floor.name })}
        >
          {Array.from({ length: floor.rows * floor.cols }, (_, index) => {
            const row = Math.floor(index / floor.cols);
            const col = index % floor.cols;
            const seat = byCell.get(cellKey({ row, col }));
            if (!seat) return <div key={`${row}:${col}`} className="h-[4.5rem] w-16" aria-hidden />;
            const label = describeSeat(seat, t);
            const glyph = (
              <SeatGlyph
                seat={seat}
                tone={TONE[seat.state]}
                selected={seat.id === selectedSeatId}
              />
            );
            if (onPick) {
              const free = canPick(seat);
              return (
                <button
                  key={seat.id}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-pressed={seat.id === selectedSeatId}
                  disabled={!free}
                  onClick={() => onPick(seat)}
                  className="rounded-md enabled:cursor-pointer enabled:hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70 focus-visible:outline-2 focus-visible:outline-zinc-900"
                >
                  {glyph}
                </button>
              );
            }
            const studentId = seat.bookings[0]?.studentId;
            return studentId ? (
              <Link
                key={seat.id}
                href={`/dashboard/students/${studentId}`}
                title={label}
                aria-label={label}
                className="rounded-md hover:brightness-95"
              >
                {glyph}
              </Link>
            ) : (
              <div key={seat.id} title={label} role="img" aria-label={label}>
                {glyph}
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex justify-center">
          <span className="rounded-t-md border-x-2 border-t-2 border-zinc-400 bg-white px-6 py-0.5 text-[11px] font-medium tracking-wide text-zinc-500 uppercase dark:border-zinc-600 dark:bg-zinc-900">
            {t('Entrance')}
          </span>
        </div>
      </div>
    </div>
  );
}

const SAMPLE = { type: 'REGULAR', hasAc: false, hasLocker: false, status: 'ACTIVE' } as const;

export function OccupancyLegend({ expiring = true }: { expiring?: boolean }) {
  const t = useT();
  const items: {
    label: string;
    tone: DeskTone;
    seat: Pick<Seat, 'label' | 'type' | 'hasAc' | 'hasLocker' | 'status'>;
  }[] = [
    { label: 'Free', tone: 'free', seat: { ...SAMPLE, label: '1' } },
    { label: 'Booked', tone: 'booked', seat: { ...SAMPLE, label: '2' } },
    ...(expiring
      ? [
          {
            label: 'Ends within 7 days',
            tone: 'expiring' as const,
            seat: { ...SAMPLE, label: '3' },
          },
        ]
      : []),
    {
      label: 'Under repair',
      tone: 'repair',
      seat: { ...SAMPLE, label: '4', status: 'UNDER_REPAIR' },
    },
  ];
  return (
    <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1">
          <SeatGlyph seat={item.seat} tone={item.tone} className="h-9 w-8" />
          {t(item.label)}
        </li>
      ))}
    </ul>
  );
}
