'use client';

import { useActionState, useState } from 'react';
import { createBranchSchema, updateBranchSchema, type Branch } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TextAreaField, TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { createBranchAction, updateBranchAction } from './actions';
import { useT } from '@/lib/i18n/client';

/** Creates a branch (no `branch`) or edits one. `next="setup"` continues into the setup wizard. */
export function BranchForm({ branch, next }: { branch?: Branch; next?: 'setup' }) {
  const t = useT();
  const [state, action, pending] = useActionState(
    branch ? updateBranchAction.bind(null, branch.id) : createBranchAction,
    {},
  );
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(
    branch ? updateBranchSchema : createBranchSchema,
  );
  const e = errorsFor(state.fieldErrors);
  const value = (name: keyof Branch) =>
    v[name] ?? (branch?.[name] as string | null | undefined) ?? '';
  const [open24Hours, setOpen24Hours] = useState(branch?.open24Hours ?? false);

  return (
    <form
      action={action}
      {...formProps}
      onSubmit={validateSubmit}
      className="grid gap-4 sm:grid-cols-2"
    >
      {next && <input type="hidden" name="$next" value={next} />}
      <div className="sm:col-span-2">
        {state.error && <Alert kind="error">{t(state.error)}</Alert>}
        {state.success && <Alert kind="success">{t(state.success)}</Alert>}
      </div>
      <TextField
        label={t('Branch name')}
        name="name"
        defaultValue={value('name')}
        errors={e.name}
        required
      />
      <TextField
        label={t('Contact number')}
        name="phone"
        type="tel"
        defaultValue={value('phone')}
        errors={e.phone}
      />
      <div className="sm:col-span-2">
        <TextField
          label={t('Address')}
          name="address"
          defaultValue={value('address')}
          errors={e.address}
        />
      </div>
      <TextField label={t('City')} name="city" defaultValue={value('city')} errors={e.city} />
      <TextField
        label={t('PIN code')}
        name="pincode"
        inputMode="numeric"
        maxLength={6}
        defaultValue={value('pincode')}
        errors={e.pincode}
      />
      <TextField
        label={t('Email')}
        name="email"
        type="email"
        defaultValue={value('email')}
        errors={e.email}
      />
      <TextField
        label={t('GSTIN (optional)')}
        name="gstin"
        maxLength={15}
        defaultValue={value('gstin')}
        errors={e.gstin}
        hint={t('Only if you give GST bills.')}
      />
      <div className="flex flex-col gap-3 sm:col-span-2">
        <Checkbox
          label={t('Open 24 hours')}
          name="open24Hours"
          checked={open24Hours}
          onChange={(event) => setOpen24Hours(event.target.checked)}
        />
        {!open24Hours && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label={t('Opens at')}
              name="openTime"
              type="time"
              defaultValue={value('openTime')}
              errors={e.openTime}
            />
            <TextField
              label={t('Closes at')}
              name="closeTime"
              type="time"
              defaultValue={value('closeTime')}
              errors={e.closeTime}
            />
          </div>
        )}
      </div>
      <div className="sm:col-span-2">
        <TextAreaField
          label={t('Library rules')}
          name="rules"
          defaultValue={value('rules')}
          errors={e.rules}
          hint={t('Shown to students later, e.g. silence, no food, ID card needed.')}
        />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending
            ? t('Saving…')
            : branch
              ? t('Save changes')
              : next
                ? t('Create branch and continue')
                : t('Create branch')}
        </Button>
      </div>
    </form>
  );
}
