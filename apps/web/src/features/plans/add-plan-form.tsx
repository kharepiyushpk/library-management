'use client';

import { useActionState } from 'react';
import { createPlanSchema, formatShiftRange, type Shift } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { rupeeFields } from '@/lib/money-input';
import { useFormValidation } from '@/lib/use-form-validation';
import { createPlanAction } from './actions';
import { useT } from '@/lib/i18n/client';

const money = rupeeFields(
  {
    price: 'pricePaise',
    admissionFee: 'admissionFeePaise',
    securityDeposit: 'securityDepositPaise',
    lockerFee: 'lockerFeePaise',
  },
  { price: 'Enter the price' },
);
/** A blank name is filled in by the server ("Morning · 3 months"), so it passes here. */
const planChecks = {
  ...money,
  toInput: (values: Record<string, string>) => ({
    ...(money.toInput(values) as object),
    name: values.name?.trim() || 'Plan',
  }),
};

export function AddPlanForm({ branchId, shifts }: { branchId: string; shifts: Shift[] }) {
  const t = useT();
  const activeShifts = shifts.filter((shift) => shift.isActive);
  const [state, action, pending] = useActionState(
    createPlanAction.bind(
      null,
      branchId,
      activeShifts.map(({ id, name }) => ({ id, name })),
    ),
    {},
  );
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(createPlanSchema, planChecks);
  const e = errorsFor(state.fieldErrors);

  if (activeShifts.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        {t('Add a shift first; every plan is for one shift.')}
      </p>
    );
  }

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
      <SelectField
        label={t('Shift')}
        name="shiftId"
        defaultValue={v.shiftId ?? activeShifts[0]!.id}
        errors={e.shiftId}
      >
        {activeShifts.map((shift) => (
          <option key={shift.id} value={shift.id}>
            {shift.name} ({formatShiftRange(shift)})
          </option>
        ))}
      </SelectField>
      <TextField
        label={t('Duration')}
        name="durationCount"
        type="number"
        min={1}
        defaultValue={v.durationCount ?? '1'}
        errors={e.durationCount}
        required
      />
      <SelectField
        label={t('Unit')}
        name="durationUnit"
        defaultValue={v.durationUnit ?? 'MONTH'}
        errors={e.durationUnit}
      >
        <option value="MONTH">{t('Months')}</option>
        <option value="DAY">{t('Days')}</option>
      </SelectField>
      <TextField
        label={t('Price')}
        suffix="(₹)"
        name="price"
        inputMode="decimal"
        defaultValue={v.price}
        errors={e.price}
        required
      />
      <TextField
        label={t('Admission fee')}
        suffix="(₹)"
        name="admissionFee"
        inputMode="decimal"
        defaultValue={v.admissionFee}
        errors={e.admissionFee}
        hint={t('One time, at joining.')}
      />
      <TextField
        label={t('Security deposit')}
        suffix="(₹)"
        name="securityDeposit"
        inputMode="decimal"
        defaultValue={v.securityDeposit}
        errors={e.securityDeposit}
        hint={t('Refundable.')}
      />
      <TextField
        label={t('Locker fee')}
        suffix="(₹)"
        name="lockerFee"
        inputMode="decimal"
        defaultValue={v.lockerFee}
        errors={e.lockerFee}
        hint={t('Per plan, if they take a locker.')}
      />
      <div className="sm:col-span-2">
        <TextField
          label={t('Plan name (optional)')}
          name="name"
          defaultValue={v.name}
          errors={e.name}
          hint={t('Left blank: shift and duration, e.g. Morning · 3 months.')}
        />
      </div>
      <div className="sm:col-span-3">
        <Button type="submit" disabled={pending}>
          {pending ? t('Adding…') : t('Add plan')}
        </Button>
      </div>
    </form>
  );
}
