'use client';

import { useEffect, useState, useTransition } from 'react';
import { formatDate, formatRupees, planEndDate, type Occupancy, type Plan } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { SelectField, TextField } from '@/components/ui/field';
import { occupancyAction } from './actions';
import { OccupancyLegend, OccupancyRoom } from './occupancy-room';
import { useT } from '@/lib/i18n/client';

export interface SeatChoice {
  planId: string;
  seatId: string;
  startDate: string;
}

/**
 * Plan + start date + a seat picked on the map. Only seats free for the plan's shift over the whole
 * plan period can be picked. Renders hidden planId / seatId / startDate inputs for a form.
 */
export function SeatPicker({
  branchId,
  plans,
  today,
  initial,
  allowNone = false,
  errors,
  onChange,
}: {
  branchId: string;
  plans: Plan[];
  today: string;
  initial?: Partial<SeatChoice>;
  /** Admission: "No seat yet" is a valid choice. */
  allowNone?: boolean;
  errors?: string[];
  onChange?: (choice: SeatChoice) => void;
}) {
  const t = useT();
  const active = plans.filter((plan) => plan.isActive);
  const [planId, setPlanId] = useState(initial?.planId ?? (allowNone ? '' : (active[0]?.id ?? '')));
  const [startDate, setStartDate] = useState(initial?.startDate ?? today);
  const [seatId, setSeatId] = useState(initial?.seatId ?? '');
  // Kept with the plan and date it was loaded for, so a stale map is never shown.
  const [loaded, setLoaded] = useState<{
    key: string;
    occupancy: Occupancy | null;
    error?: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const plan = active.find((p) => p.id === planId);
  const key = `${planId}|${startDate}`;
  const ready = Boolean(planId) && /^\d{4}-\d{2}-\d{2}$/.test(startDate);
  const occupancy = ready && loaded?.key === key ? loaded.occupancy : null;
  const error = ready && loaded?.key === key ? loaded.error : undefined;

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    startTransition(async () => {
      const result = await occupancyAction(branchId, { planId }, startDate);
      if (stale) return;
      setLoaded({ key, occupancy: result.occupancy ?? null, error: result.error });
      // Keep the picked seat only if it is still free for this plan and date.
      const seats = result.occupancy?.floors.flatMap((floor) => floor.seats) ?? [];
      setSeatId((current) =>
        seats.some((seat) => seat.id === current && seat.state === 'FREE') ? current : '',
      );
    });
    return () => {
      stale = true;
    };
  }, [branchId, planId, startDate, key, ready]);

  useEffect(() => {
    onChange?.({ planId, seatId, startDate });
  }, [planId, seatId, startDate, onChange]);

  if (active.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        {t('This branch has no active plans yet. Add one under Branches → Plans & fees.')}
      </p>
    );
  }

  const seat = occupancy?.floors.flatMap((floor) => floor.seats).find((s) => s.id === seatId);

  return (
    <div className="flex flex-col gap-4">
      <input type="hidden" name="planId" value={planId} />
      <input type="hidden" name="seatId" value={planId ? seatId : ''} />
      <input type="hidden" name="startDate" value={startDate} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={t('Plan')}
          name="$plan"
          value={planId}
          onChange={(event) => setPlanId(event.target.value)}
        >
          {allowNone && <option value="">{t('No seat yet')}</option>}
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {formatRupees(p.pricePaise)}
            </option>
          ))}
        </SelectField>
        {planId && (
          <TextField
            label={t('Starts on')}
            name="$startDate"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            hint={
              plan
                ? `Ends on ${formatDate(planEndDate(startDate || today, plan.durationUnit, plan.durationCount))}`
                : undefined
            }
            required
          />
        )}
      </div>

      {planId && (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            {seat ? (
              <>
                Seat <strong>{seat.label}</strong> picked.
              </>
            ) : (
              <>Pick a free (green) seat for the {plan?.shiftName} shift.</>
            )}
            {occupancy && (
              <span className="ml-2 text-zinc-500">
                {occupancy.counts.free} of {occupancy.counts.total} free for the whole period.
              </span>
            )}
          </p>
          {errors?.map((message) => (
            <p key={message} className="text-xs text-red-600">
              {message}
            </p>
          ))}
          {error && <Alert kind="error">{t(error)}</Alert>}
          <div className={`flex flex-col gap-4 ${pending ? 'opacity-60' : ''}`}>
            {occupancy?.floors.map((floor) => (
              <div key={floor.id} className="flex flex-col gap-2">
                {occupancy.floors.length > 1 && (
                  <h3 className="text-sm font-medium">{floor.name}</h3>
                )}
                <OccupancyRoom
                  floor={floor}
                  selectedSeatId={seatId}
                  onPick={(picked) => setSeatId(picked.id)}
                />
              </div>
            ))}
            {occupancy && occupancy.floors.length === 0 && (
              <p className="text-sm text-zinc-500">{t('This branch has no floors yet.')}</p>
            )}
            {!occupancy && pending && (
              <p className="text-sm text-zinc-500">{t('Loading seats…')}</p>
            )}
          </div>
          <OccupancyLegend expiring={false} />
        </div>
      )}
    </div>
  );
}
