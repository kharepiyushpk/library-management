'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import {
  BOOKING_END_REASON_LABEL,
  addDays,
  formatDate,
  type Booking,
  type Occupancy,
  type Plan,
  type Student,
} from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  bookSeatAction,
  cancelBookingAction,
  changeSeatAction,
  endBookingAction,
  occupancyAction,
  swapSeatsAction,
} from './actions';
import { OccupancyLegend, OccupancyRoom } from './occupancy-room';
import { SeatPicker, type SeatChoice } from './seat-picker';
import { useT } from '@/lib/i18n/client';

type Mode = { kind: 'change' | 'swap' | 'end'; booking: Booking } | { kind: 'book' } | null;

const dateInput =
  'rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900';

/** The student's bookings, newest first, with the actions a running one allows; and booking a new seat. */
export function BookingsPanel({
  student,
  plans,
  today,
  canCancel,
}: {
  student: Student;
  plans: Plan[];
  today: string;
  canCancel: boolean;
}) {
  const t = useT();
  const [mode, setMode] = useState<Mode>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const act = (work: () => Promise<{ error?: string }>, done?: () => void) =>
    startTransition(async () => {
      const result = await work();
      setError(result.error);
      if (!result.error) {
        setMode(null);
        done?.();
      }
    });

  const counted = student.bookings.filter((b) => b.status !== 'CANCELLED');
  // Renewal starts the day after the last booked day (or today if that has passed).
  const lastEnd = counted
    .map((b) => b.endDate)
    .sort()
    .at(-1);
  const renewFrom = lastEnd && lastEnd >= today ? addDays(lastEnd, 1) : today;
  const lastPlan = counted[0]?.planId;
  const canBook = student.status === 'ACTIVE';

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert kind="error">{t(error)}</Alert>}

      {student.bookings.length === 0 ? (
        <p className="text-sm text-zinc-500">{t('No seat booked yet.')}</p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {student.bookings.map((booking) => {
            const running = booking.status === 'ACTIVE' && booking.endDate >= today;
            const open =
              mode && mode.kind !== 'book' && mode.booking.id === booking.id ? mode : null;
            return (
              <li key={booking.id} className="flex flex-col gap-3 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div
                    className={booking.status === 'CANCELLED' ? 'text-zinc-400 line-through' : ''}
                  >
                    <p className="text-sm">
                      <span className="font-semibold">Seat {booking.seatLabel}</span>
                      <span className="text-zinc-500"> · {booking.floorName}</span> ·{' '}
                      {booking.shiftName} ({booking.startTime}–{booking.endTime})
                    </p>
                    <p className="text-xs text-zinc-500">
                      {booking.planName} · {formatDate(booking.startDate)} to{' '}
                      {formatDate(booking.endDate)}
                      {booking.endedReason &&
                        ` · ${t(BOOKING_END_REASON_LABEL[booking.endedReason])}`}
                      {booking.startDate > today &&
                        booking.status === 'ACTIVE' &&
                        ' · starts later'}
                    </p>
                  </div>
                  {running && canBook && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        className="px-3 py-1 text-xs"
                        onClick={() => setMode({ kind: 'change', booking })}
                      >
                        {t('Change seat')}
                      </Button>
                      <Button
                        variant="secondary"
                        className="px-3 py-1 text-xs"
                        onClick={() => setMode({ kind: 'swap', booking })}
                      >
                        {t('Swap')}
                      </Button>
                      <Button
                        variant="secondary"
                        className="px-3 py-1 text-xs"
                        onClick={() => setMode({ kind: 'end', booking })}
                      >
                        {t('End early')}
                      </Button>
                      {canCancel && (
                        <Button
                          variant="danger"
                          className="px-3 py-1 text-xs"
                          disabled={pending}
                          onClick={() => {
                            if (
                              confirm(
                                `Cancel seat ${booking.seatLabel} (${formatDate(booking.startDate)} to ${formatDate(booking.endDate)})? It will be as if it was never booked.`,
                              )
                            ) {
                              act(() => cancelBookingAction(booking.id));
                            }
                          }}
                        >
                          {t('Cancel')}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                {open?.kind === 'end' && (
                  <EndForm
                    booking={booking}
                    today={today}
                    pending={pending}
                    onClose={() => setMode(null)}
                    onSubmit={(date) => act(() => endBookingAction(booking.id, date))}
                  />
                )}
                {(open?.kind === 'change' || open?.kind === 'swap') && (
                  <MoveForm
                    kind={open.kind}
                    booking={booking}
                    today={today}
                    pending={pending}
                    onClose={() => setMode(null)}
                    onSubmit={(target, fromDate) =>
                      act(() =>
                        open.kind === 'change'
                          ? changeSeatAction(booking.id, target, fromDate)
                          : swapSeatsAction(booking.id, target, fromDate),
                      )
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canBook &&
        (mode?.kind === 'book' ? (
          <BookForm
            branchId={student.branchId}
            plans={plans}
            today={today}
            initial={{ planId: lastPlan, startDate: renewFrom }}
            pending={pending}
            onClose={() => setMode(null)}
            onSubmit={(choice) => act(() => bookSeatAction(student.id, choice))}
          />
        ) : (
          <div>
            <Button onClick={() => setMode({ kind: 'book' })}>
              {counted.length ? t('Renew / book another seat') : t('Book a seat')}
            </Button>
          </div>
        ))}
      {!canBook && (
        <p className="text-sm text-zinc-500">
          {t('Make the student active again to book a seat.')}
        </p>
      )}
    </div>
  );
}

function EndForm({
  booking,
  today,
  pending,
  onClose,
  onSubmit,
}: {
  booking: Booking;
  today: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (date: string) => void;
}) {
  const t = useT();
  const earliest = booking.startDate > today ? booking.startDate : today;
  const [date, setDate] = useState(earliest);
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t('Last day at the seat')}</span>
        <input
          type="date"
          className={dateInput}
          value={date}
          min={booking.startDate}
          max={addDays(booking.endDate, -1)}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <Button disabled={pending || !date} onClick={() => onSubmit(date)}>
        {t('End booking')}
      </Button>
      <Button variant="secondary" onClick={onClose}>
        {t('Close')}
      </Button>
    </div>
  );
}

/** Change seat: pick a free seat. Swap: pick a seat someone else holds in the same shift. */
function MoveForm({
  kind,
  booking,
  today,
  pending,
  onClose,
  onSubmit,
}: {
  kind: 'change' | 'swap';
  booking: Booking;
  today: string;
  pending: boolean;
  onClose: () => void;
  /** target: a seat id (change) or the other booking's id (swap). */
  onSubmit: (target: string, fromDate: string) => void;
}) {
  const t = useT();
  const [fromDate, setFromDate] = useState(booking.startDate > today ? booking.startDate : today);
  const [occupancy, setOccupancy] = useState<Occupancy | null>(null);
  const [target, setTarget] = useState<{ seatId: string; id: string; label: string } | null>(null);
  const [error, setError] = useState<string>();
  const [loading, startLoading] = useTransition();

  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) return;
    let stale = false;
    startLoading(async () => {
      const result = await occupancyAction(
        booking.branchId,
        { shiftId: booking.shiftId },
        fromDate,
      );
      if (stale) return;
      setError(result.error);
      setOccupancy(result.occupancy ?? null);
      setTarget(null);
    });
    return () => {
      stale = true;
    };
  }, [booking.branchId, booking.shiftId, fromDate]);

  // Swapping needs another student's booking on a seat of the same shift.
  const swapWith = useCallback(
    (seat: Occupancy['floors'][number]['seats'][number]) =>
      seat.bookings.find(
        (b) => b.studentId !== booking.studentId && b.shiftName === booking.shiftName,
      ),
    [booking.studentId, booking.shiftName],
  );

  return (
    <div className="flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
      <p className="text-sm">
        {kind === 'change'
          ? `Move from seat ${booking.seatLabel} to a free seat (${booking.shiftName} shift).`
          : `Pick the seat of the student to swap with (same ${booking.shiftName} shift).`}{' '}
        Seat {booking.seatLabel} is kept until the day before.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">{t('From')}</span>
        <input
          type="date"
          className={`${dateInput} w-44`}
          value={fromDate}
          min={booking.startDate > today ? booking.startDate : today}
          max={booking.endDate}
          onChange={(e) => setFromDate(e.target.value)}
        />
      </label>
      {error && <Alert kind="error">{t(error)}</Alert>}
      <div className={`flex flex-col gap-3 ${loading ? 'opacity-60' : ''}`}>
        {occupancy?.floors.map((floor) => (
          <div key={floor.id} className="flex flex-col gap-2">
            {occupancy.floors.length > 1 && <h3 className="text-sm font-medium">{floor.name}</h3>}
            <OccupancyRoom
              floor={floor}
              selectedSeatId={target?.seatId}
              canPick={(seat) =>
                kind === 'change'
                  ? seat.state === 'FREE'
                  : seat.id !== booking.seatId && Boolean(swapWith(seat))
              }
              onPick={(seat) => {
                if (kind === 'change')
                  setTarget({ seatId: seat.id, id: seat.id, label: seat.label });
                else {
                  const other = swapWith(seat)!;
                  setTarget({
                    seatId: seat.id,
                    id: other.id,
                    label: `${seat.label} (${other.studentName})`,
                  });
                }
              }}
            />
          </div>
        ))}
      </div>
      <OccupancyLegend />
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending || !target}
          onClick={() => target && onSubmit(target.id, fromDate)}
        >
          {!target
            ? t('Pick a seat')
            : kind === 'change'
              ? `Move to ${target.label}`
              : `Swap with ${target.label}`}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {t('Close')}
        </Button>
      </div>
    </div>
  );
}

function BookForm({
  branchId,
  plans,
  today,
  initial,
  pending,
  onClose,
  onSubmit,
}: {
  branchId: string;
  plans: Plan[];
  today: string;
  initial: Partial<SeatChoice>;
  pending: boolean;
  onClose: () => void;
  onSubmit: (choice: SeatChoice) => void;
}) {
  const t = useT();
  const [choice, setChoice] = useState<SeatChoice | null>(null);
  return (
    <div className="flex flex-col gap-3 rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
      <SeatPicker
        branchId={branchId}
        plans={plans}
        today={today}
        initial={initial}
        onChange={setChoice}
      />
      <div className="flex flex-wrap gap-2">
        <Button disabled={pending || !choice?.seatId} onClick={() => choice && onSubmit(choice)}>
          {pending ? t('Booking…') : t('Book seat')}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {t('Close')}
        </Button>
      </div>
    </div>
  );
}
