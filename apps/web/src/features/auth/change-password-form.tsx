'use client';

import { useActionState } from 'react';
import { changePasswordSchema } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { changePasswordAction } from './actions';
import { useT } from '@/lib/i18n/client';

export function ChangePasswordForm() {
  const t = useT();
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
      {state.error && <Alert kind="error">{t(state.error)}</Alert>}
      {state.success && <Alert kind="success">{t(state.success)}</Alert>}
      <TextField
        label={t('Current password')}
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        errors={e.currentPassword}
        required
      />
      <TextField
        label={t('New password')}
        name="newPassword"
        type="password"
        autoComplete="new-password"
        errors={e.newPassword}
        hint={t('At least 8 characters, with a letter and a number.')}
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? t('Saving…') : t('Change password')}
      </Button>
    </form>
  );
}
