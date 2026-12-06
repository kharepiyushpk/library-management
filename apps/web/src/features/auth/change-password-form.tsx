'use client';

import { useActionState } from 'react';
import { changePasswordSchema } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { changePasswordAction } from './actions';

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, {});
  const { formProps, validateSubmit, errorsFor } = useFormValidation(changePasswordSchema);
  const e = errorsFor(state.fieldErrors);
  return (
    <form
      action={action}
      {...formProps}
      onSubmit={validateSubmit}
      className="flex max-w-sm flex-col gap-4"
    >
      {state.error && <Alert kind="error">{state.error}</Alert>}
      {state.success && <Alert kind="success">{state.success}</Alert>}
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        errors={e.currentPassword}
        required
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        errors={e.newPassword}
        hint="At least 8 characters, with a letter and a number."
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Change password'}
      </Button>
    </form>
  );
}
