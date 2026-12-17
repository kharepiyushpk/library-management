'use client';

import { useActionState } from 'react';
import { createStaffSchema, type BranchSummary, type Role } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { createStaffAction } from './actions';
import { useT } from '@/lib/i18n/client';

/** Branch ticks repeat the name "branchIds"; they count only when the form shows branches. */
const staffChecks = {
  toInput: (values: Record<string, string>, form?: HTMLFormElement) => {
    const data = form ? new FormData(form) : null;
    return {
      ...values,
      branchIds: data?.has('$branches') ? data.getAll('branchIds').map(String) : undefined,
    };
  },
};

export function AddStaffForm({
  actorRole,
  branches,
}: {
  actorRole: Role;
  branches: BranchSummary[];
}) {
  const t = useT();
  const [state, action, pending] = useActionState(createStaffAction, {});
  const v = state.values ?? {};
  const { formProps, validateSubmit, errorsFor } = useFormValidation(
    createStaffSchema,
    staffChecks,
  );
  const e = errorsFor(state.fieldErrors);
  return (
    <form
      action={action}
      {...formProps}
      onSubmit={validateSubmit}
      className="grid gap-4 sm:grid-cols-2"
    >
      <div className="sm:col-span-2">
        {state.error && <Alert kind="error">{t(state.error)}</Alert>}
        {state.success && <Alert kind="success">{t(state.success)}</Alert>}
      </div>
      <TextField label={t('Name')} name="name" defaultValue={v.name} errors={e.name} required />
      <SelectField label={t('Role')} name="role" defaultValue={v.role ?? 'STAFF'} errors={e.role}>
        <option value="STAFF">{t('Staff')}</option>
        {actorRole === 'OWNER' && <option value="MANAGER">{t('Manager')}</option>}
      </SelectField>
      <TextField
        label={t('Email')}
        name="email"
        type="email"
        defaultValue={v.email}
        errors={e.email}
      />
      <TextField
        label={t('Mobile number')}
        name="phone"
        type="tel"
        defaultValue={v.phone}
        errors={e.phone}
      />
      <TextField
        label={t('Password')}
        name="password"
        type="password"
        autoComplete="new-password"
        errors={e.password}
        hint={t('At least 8 characters. Share it with them; they can change it later.')}
        required
      />
      {branches.length > 0 && (
        <fieldset className="flex flex-col gap-2 sm:col-span-2">
          <input type="hidden" name="$branches" value="1" />
          <legend className="mb-1 text-sm font-medium">{t('Works at')}</legend>
          <div className="flex flex-wrap gap-4">
            {branches.map((branch) => (
              <label key={branch.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="branchIds"
                  value={branch.id}
                  defaultChecked={branches.length === 1}
                  className="size-4 accent-zinc-900"
                />
                {branch.name}
              </label>
            ))}
          </div>
          {e.branchIds && <p className="text-xs text-red-600">{e.branchIds[0]}</p>}
        </fieldset>
      )}
      <div className="flex items-end">
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? t('Adding…') : t('Add login')}
        </Button>
      </div>
    </form>
  );
}
