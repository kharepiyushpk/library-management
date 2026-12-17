'use client';

import { useActionState, useState } from 'react';
import { MAX_FLOOR_COLS, MAX_FLOOR_ROWS, createFloorSchema } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { SelectField, TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { createFloorAction } from './actions';
import { useT } from '@/lib/i18n/client';

/** Adds a floor and fills its grid with numbered seats (the seat-grid generator). */
export function AddFloorForm({
  branchId,
  suggestedName = 'Ground floor',
}: {
  branchId: string;
  suggestedName?: string;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(createFloorAction.bind(null, branchId), {});
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(createFloorSchema);
  const e = errorsFor(state.fieldErrors);
  const [rows, setRows] = useState(v.rows ?? '5');
  const [cols, setCols] = useState(v.cols ?? '10');
  const [prefix, setPrefix] = useState(v.seatPrefix ?? '');
  const [start, setStart] = useState(v.startNumber ?? '1');
  const total = (Number(rows) || 0) * (Number(cols) || 0);
  const first = Number(start) || 1;

  return (
    <form
      action={action}
      {...formProps}
      onSubmit={validateSubmit}
      className="grid gap-4 sm:grid-cols-3"
    >
      <div className="sm:col-span-3">
        {state.error && <Alert kind="error">{t(state.error)}</Alert>}
        {state.success && <Alert kind="success">{t(state.success)}</Alert>}
      </div>
      <TextField
        label={t('Floor / hall name')}
        name="name"
        defaultValue={v.name ?? suggestedName}
        errors={e.name}
        required
      />
      <TextField
        label={t('Rows')}
        name="rows"
        type="number"
        min={1}
        max={MAX_FLOOR_ROWS}
        value={rows}
        onChange={(event) => setRows(event.target.value)}
        errors={e.rows}
        required
      />
      <TextField
        label={t('Seats per row')}
        name="cols"
        type="number"
        min={1}
        max={MAX_FLOOR_COLS}
        value={cols}
        onChange={(event) => setCols(event.target.value)}
        errors={e.cols}
        required
      />
      <TextField
        label={t('Seat number prefix')}
        name="seatPrefix"
        value={prefix}
        onChange={(event) => setPrefix(event.target.value)}
        maxLength={5}
        errors={e.seatPrefix}
        hint={t('Optional, e.g. A gives A1, A2 …')}
      />
      <TextField
        label={t('First seat number')}
        name="startNumber"
        type="number"
        min={1}
        value={start}
        onChange={(event) => setStart(event.target.value)}
        errors={e.startNumber}
      />
      <SelectField
        label={t('Seat type')}
        name="seatType"
        defaultValue={v.seatType ?? 'REGULAR'}
        errors={e.seatType}
      >
        <option value="REGULAR">{t('Regular desk')}</option>
        <option value="CABIN">{t('Cabin')}</option>
      </SelectField>
      <div className="flex flex-col gap-2 sm:col-span-3">
        <Checkbox label={t('All seats are AC')} name="hasAc" defaultChecked={v.hasAc === 'true'} />
        <Checkbox
          label={t('Fill the grid with seats now (you can remove seats for aisles afterwards)')}
          name="fillSeats"
          defaultChecked={v.fillSeats ? v.fillSeats === 'true' : true}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
        <Button type="submit" disabled={pending}>
          {pending ? t('Adding…') : t('Add floor')}
        </Button>
        {total > 0 && (
          <span className="text-sm text-zinc-500">
            {t('{n} seats: {from} to {to}', {
              n: total,
              from: `${prefix}${first}`,
              to: `${prefix}${first + total - 1}`,
            })}
          </span>
        )}
      </div>
    </form>
  );
}
