'use client';

import { useActionState } from 'react';
import { createHolidaySchema, type Holiday } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { addHolidayAction, removeHolidayAction } from './actions';
import { useT } from '@/lib/i18n/client';

const dateFormat = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function Holidays({
  branchId,
  holidays,
  canEdit,
}: {
  branchId: string;
  holidays: Holiday[];
  canEdit: boolean;
}) {
  const t = useT();
  const [state, action, pending] = useActionState(addHolidayAction.bind(null, branchId), {});
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(createHolidaySchema);
  const e = errorsFor(state.fieldErrors);
  return (
    <div className="flex flex-col gap-4">
      {holidays.length === 0 ? (
        <p className="text-sm text-zinc-500">{t('No holidays added.')}</p>
      ) : (
        <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-900">
          {holidays.map((holiday) => (
            <li key={holiday.id} className="flex items-center justify-between py-2">
              <span>
                <span className="font-medium">{dateFormat.format(new Date(holiday.date))}</span> ·{' '}
                {holiday.name}
              </span>
              {canEdit && (
                <form action={removeHolidayAction.bind(null, holiday.id)}>
                  <Button type="submit" variant="secondary" className="px-2 py-1 text-xs">
                    {t('Remove')}
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form
          action={action}
          {...formProps}
          onSubmit={validateSubmit}
          className="grid gap-3 sm:grid-cols-[10rem_1fr_auto] sm:items-end"
        >
          <TextField
            label={t('Date')}
            name="date"
            type="date"
            defaultValue={v.date}
            errors={e.date}
            required
          />
          <TextField
            label={t('Occasion')}
            name="name"
            defaultValue={v.name}
            errors={e.name}
            placeholder={t('Diwali')}
            required
          />
          <Button type="submit" disabled={pending}>
            {t('Add holiday')}
          </Button>
          {state.error && (
            <div className="sm:col-span-3">
              <Alert kind="error">{t(state.error)}</Alert>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
