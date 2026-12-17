'use client';

import { useActionState, useTransition } from 'react';
import { updateFloorSchema, type Floor } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { deleteFloorAction, updateFloorAction } from './actions';
import { useT } from '@/lib/i18n/client';

export function FloorSettingsForm({ floor }: { floor: Floor }) {
  const t = useT();
  const [state, action, pending] = useActionState(updateFloorAction.bind(null, floor.id), {});
  const [deleting, startDelete] = useTransition();
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(updateFloorSchema);
  const e = errorsFor(state.fieldErrors);

  function remove() {
    const seats = floor.seats.length;
    if (
      !window.confirm(
        `Delete ${floor.name}${seats ? ` and its ${seats} seats` : ''}? This cannot be undone.`,
      )
    )
      return;
    startDelete(async () => {
      const result = await deleteFloorAction(floor.id);
      if (result.error) window.alert(result.error);
    });
  }

  return (
    <form
      action={action}
      {...formProps}
      onSubmit={validateSubmit}
      className="grid gap-3 sm:grid-cols-[1fr_6rem_6rem_auto_auto] sm:items-end"
    >
      <TextField
        label={t('Name')}
        name="name"
        defaultValue={v.name ?? floor.name}
        errors={e.name}
      />
      <TextField
        label={t('Rows')}
        name="rows"
        type="number"
        min={1}
        max={50}
        defaultValue={v.rows ?? floor.rows}
        errors={e.rows}
      />
      <TextField
        label={t('Per row')}
        name="cols"
        type="number"
        min={1}
        max={50}
        defaultValue={v.cols ?? floor.cols}
        errors={e.cols}
      />
      <Button type="submit" variant="secondary" disabled={pending}>
        {t('Save')}
      </Button>
      <Button type="button" variant="danger" disabled={deleting} onClick={remove}>
        {t('Delete floor')}
      </Button>
      {(state.error || state.success) && (
        <div className="sm:col-span-5">
          <Alert kind={state.error ? 'error' : 'success'}>{state.error ?? state.success}</Alert>
        </div>
      )}
    </form>
  );
}
