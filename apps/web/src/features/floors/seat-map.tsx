'use client';

import { useMemo, useState, useTransition } from 'react';
import { cellKey, type Floor, type Seat } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  addSeatAction,
  fillFloorAction,
  removeSeatsAction,
  updateSeatsAction,
  type SeatActionResult,
} from './actions';
import { SeatGlyph, SeatPatterns } from './seat-glyph';
import { useT } from '@/lib/i18n/client';

function describe(seat: Seat): string {
  return [
    `Seat ${seat.label}`,
    seat.type === 'CABIN' ? 'cabin' : 'desk',
    seat.hasAc ? 'AC' : 'non-AC',
    seat.hasLocker ? 'with locker' : null,
    seat.status === 'UNDER_REPAIR' ? 'under repair' : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * The floor's seat grid. Read-only for staff. For the owner and managers: click seats to select them,
 * then change them together; click an empty cell to put a seat there.
 */
export function SeatMap({ floor, canEdit }: { floor: Floor; canEdit: boolean }) {
  const t = useT();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const [label, setLabel] = useState('');
  const [pending, startTransition] = useTransition();

  const byCell = useMemo(
    () => new Map(floor.seats.map((seat) => [cellKey(seat), seat])),
    [floor.seats],
  );
  // Drop ids of seats that are gone (removed, or the floor reloaded).
  const selectedIds = floor.seats.filter((seat) => selected.has(seat.id)).map((seat) => seat.id);
  const counts = {
    total: floor.seats.length,
    ac: floor.seats.filter((s) => s.hasAc).length,
    cabins: floor.seats.filter((s) => s.type === 'CABIN').length,
    lockers: floor.seats.filter((s) => s.hasLocker).length,
    repair: floor.seats.filter((s) => s.status === 'UNDER_REPAIR').length,
  };
  const emptyCells = floor.rows * floor.cols - floor.seats.length;

  function act(call: () => Promise<SeatActionResult>, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await call();
      if (result.error) setError(result.error);
      else after?.();
    });
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const change = (changes: Parameters<typeof updateSeatsAction>[2]) =>
    act(() => updateSeatsAction(floor.id, selectedIds, changes));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t('{total} seats · {ac} AC · {cabins} cabins · {lockers} with locker', counts)}
        {counts.repair > 0 && ` · ${t('{n} under repair', { n: counts.repair })}`}
      </p>

      {canEdit && (
        <div className="flex min-h-10 flex-wrap items-center gap-2 rounded-md border border-zinc-200 bg-zinc-50 p-2 text-sm dark:border-zinc-800 dark:bg-zinc-900">
          {selectedIds.length === 0 ? (
            <>
              <span className="px-1 text-zinc-500">
                {t('Click seats to select them. Click an empty cell to add a seat.')}
              </span>
              <Button
                type="button"
                variant="secondary"
                className="ml-auto px-2 py-1 text-xs"
                onClick={() => setSelected(new Set(floor.seats.map((s) => s.id)))}
              >
                {t('Select all')}
              </Button>
              {emptyCells > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  disabled={pending}
                  onClick={() => act(() => fillFloorAction(floor.id))}
                >
                  Fill {emptyCells} empty cells
                </Button>
              )}
            </>
          ) : (
            <>
              <span className="px-1 font-medium">{selectedIds.length} selected:</span>
              {[
                { label: 'AC', changes: { hasAc: true } },
                { label: 'Non-AC', changes: { hasAc: false } },
                { label: 'Cabin', changes: { type: 'CABIN' as const } },
                { label: 'Desk', changes: { type: 'REGULAR' as const } },
                { label: 'Locker', changes: { hasLocker: true } },
                { label: 'No locker', changes: { hasLocker: false } },
                { label: 'Under repair', changes: { status: 'UNDER_REPAIR' as const } },
                { label: 'Working', changes: { status: 'ACTIVE' as const } },
              ].map((button) => (
                <Button
                  key={button.label}
                  type="button"
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  disabled={pending}
                  onClick={() => change(button.changes)}
                >
                  {t(button.label)}
                </Button>
              ))}
              {selectedIds.length === 1 && (
                <span className="flex gap-1">
                  <input
                    value={label}
                    onChange={(event) => setLabel(event.target.value)}
                    placeholder={t('New no.')}
                    aria-label={t('New seat number')}
                    maxLength={10}
                    className="w-20 rounded-md border border-zinc-300 px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    className="px-2 py-1 text-xs"
                    disabled={pending || !label.trim()}
                    onClick={() =>
                      act(
                        () => updateSeatsAction(floor.id, selectedIds, { label: label.trim() }),
                        () => setLabel(''),
                      )
                    }
                  >
                    {t('Renumber')}
                  </Button>
                </span>
              )}
              <Button
                type="button"
                variant="danger"
                className="px-2 py-1 text-xs"
                disabled={pending}
                onClick={() => {
                  if (window.confirm(`Remove ${selectedIds.length} seat(s) from the map?`)) {
                    act(
                      () => removeSeatsAction(floor.id, selectedIds),
                      () => setSelected(new Set()),
                    );
                  }
                }}
              >
                {t('Remove')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="ml-auto px-2 py-1 text-xs"
                onClick={() => setSelected(new Set())}
              >
                {t('Clear')}
              </Button>
            </>
          )}
        </div>
      )}
      {error && <Alert kind="error">{t(error)}</Alert>}

      <div className="overflow-x-auto pb-2">
        {/* The room: walls around a floor. Seats side by side form long tables; empty cells are aisles. */}
        <div className="w-max rounded-lg border-[6px] border-zinc-400 bg-stone-100 p-4 dark:border-zinc-600 dark:bg-stone-900">
          <SeatPatterns />
          <div
            className={`grid gap-x-0 gap-y-5 ${pending ? 'opacity-60' : ''}`}
            style={{ gridTemplateColumns: `repeat(${floor.cols}, 4rem)` }}
            role="grid"
            aria-label={t('{floor} seat map', { floor: floor.name })}
          >
            {Array.from({ length: floor.rows * floor.cols }, (_, index) => {
              const row = Math.floor(index / floor.cols);
              const col = index % floor.cols;
              const seat = byCell.get(cellKey({ row, col }));
              if (seat) {
                const isSelected = selected.has(seat.id);
                return canEdit ? (
                  <button
                    key={seat.id}
                    type="button"
                    title={describe(seat)}
                    aria-label={describe(seat)}
                    aria-pressed={isSelected}
                    onClick={() => toggle(seat.id)}
                    className="cursor-pointer rounded-md hover:brightness-95 focus-visible:outline-2 focus-visible:outline-zinc-900"
                  >
                    <SeatGlyph seat={seat} selected={isSelected} />
                  </button>
                ) : (
                  <div key={seat.id} title={describe(seat)} role="img" aria-label={describe(seat)}>
                    <SeatGlyph seat={seat} />
                  </div>
                );
              }
              return canEdit ? (
                <button
                  key={`${row}:${col}`}
                  type="button"
                  title={t('Add a seat here')}
                  aria-label={`Add a seat at row ${row + 1}, position ${col + 1}`}
                  disabled={pending}
                  onClick={() => act(() => addSeatAction(floor.id, row, col))}
                  className="m-1 flex h-16 w-14 items-center justify-center rounded-md border border-dashed border-stone-300 text-lg text-stone-300 hover:border-stone-500 hover:text-stone-500 dark:border-stone-700 dark:text-stone-700"
                >
                  +
                </button>
              ) : (
                <div key={`${row}:${col}`} className="h-[4.5rem] w-16" aria-hidden />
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

      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-zinc-600 dark:text-zinc-400">
        {[
          {
            label: 'Desk',
            seat: { label: '1', type: 'REGULAR', hasAc: false, hasLocker: false, status: 'ACTIVE' },
          },
          {
            label: 'AC desk',
            seat: { label: '2', type: 'REGULAR', hasAc: true, hasLocker: false, status: 'ACTIVE' },
          },
          {
            label: 'Cabin',
            seat: { label: '3', type: 'CABIN', hasAc: false, hasLocker: false, status: 'ACTIVE' },
          },
          {
            label: 'With locker',
            seat: { label: '4', type: 'REGULAR', hasAc: false, hasLocker: true, status: 'ACTIVE' },
          },
          {
            label: 'Under repair',
            seat: {
              label: '5',
              type: 'REGULAR',
              hasAc: false,
              hasLocker: false,
              status: 'UNDER_REPAIR',
            },
          },
        ].map((item) => (
          <li key={item.label} className="flex items-center gap-1">
            <SeatGlyph seat={item.seat as Seat} className="h-9 w-8" />
            {t(item.label)}
          </li>
        ))}
      </ul>
    </div>
  );
}
