'use client';

import { useActionState } from 'react';
import { COMMON_SHIFTS, formatShiftRange, parseTime, createShiftSchema } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { addPresetShiftsAction, createShiftAction } from './actions';

/** One-click common shifts; ones the branch already has are left out. */
export function ShiftPresetsForm({
  branchId,
  existingNames,
}: {
  branchId: string;
  existingNames: string[];
}) {
  const [state, action, pending] = useActionState(addPresetShiftsAction.bind(null, branchId), {});
  const taken = new Set(existingNames.map((name) => name.toLowerCase()));
  const presets = COMMON_SHIFTS.filter((shift) => !taken.has(shift.name.toLowerCase()));
  if (presets.length === 0)
    return <p className="text-sm text-zinc-500">All common shifts are added.</p>;

  return (
    <form action={action} className="flex flex-col gap-3">
      {state.error && <Alert kind="error">{state.error}</Alert>}
      {state.success && <Alert kind="success">{state.success}</Alert>}
      <div className="grid gap-2 sm:grid-cols-2">
        {presets.map((shift) => (
          <label key={shift.name} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="preset"
              value={shift.name}
              className="size-4 accent-zinc-900"
            />
            <span className="font-medium">{shift.name}</span>
            <span className="text-zinc-500">
              {formatShiftRange({
                startMinute: parseTime(shift.startTime)!,
                endMinute: parseTime(shift.endTime)!,
              })}
            </span>
          </label>
        ))}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? 'Adding…' : 'Add ticked shifts'}
        </Button>
      </div>
    </form>
  );
}

export function AddShiftForm({ branchId }: { branchId: string }) {
  const [state, action, pending] = useActionState(createShiftAction.bind(null, branchId), {});
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(createShiftSchema);
  const e = errorsFor(state.fieldErrors);
  return (
    <form
      action={action}
      {...formProps}
      onSubmit={validateSubmit}
      className="grid gap-3 sm:grid-cols-[1fr_9rem_9rem_auto] sm:items-end"
    >
      <TextField
        label="Shift name"
        name="name"
        defaultValue={v.name}
        errors={e.name}
        placeholder="Early morning"
        required
      />
      <TextField
        label="Starts"
        name="startTime"
        type="time"
        defaultValue={v.startTime}
        errors={e.startTime}
        required
      />
      <TextField
        label="Ends"
        name="endTime"
        type="time"
        defaultValue={v.endTime}
        errors={e.endTime}
        required
      />
      <Button type="submit" disabled={pending}>
        Add shift
      </Button>
      <p className="text-xs text-zinc-500 sm:col-span-4">
        An end time before the start runs past midnight (night shift). The same start and end time
        means 24 hours.
      </p>
      {(state.error || state.success) && (
        <div className="sm:col-span-4">
          <Alert kind={state.error ? 'error' : 'success'}>{state.error ?? state.success}</Alert>
        </div>
      )}
    </form>
  );
}
