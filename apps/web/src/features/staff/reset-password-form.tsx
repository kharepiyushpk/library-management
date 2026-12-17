'use client';

import { useActionState } from 'react';
import { resetStaffPasswordSchema } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { useFormValidation } from '@/lib/use-form-validation';
import { resetStaffPasswordAction } from './actions';
import { useT } from '@/lib/i18n/client';

export function ResetPasswordForm({ id }: { id: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(resetStaffPasswordAction.bind(null, id), {});
  const { formProps, validateSubmit, errorsFor } = useFormValidation(resetStaffPasswordSchema);
  const fieldError = errorsFor(state.fieldErrors).newPassword?.[0];
  const message = fieldError ?? state.error ?? state.success;
  return (
    <form action={action} {...formProps} onSubmit={validateSubmit} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          name="newPassword"
          type="password"
          placeholder={t('New password')}
          aria-label={t('New password')}
          autoComplete="new-password"
          aria-invalid={fieldError ? true : undefined}
          className="w-36 rounded-md border border-zinc-300 px-2 py-1 text-sm aria-invalid:border-red-500 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <Button type="submit" variant="secondary" disabled={pending} className="px-3 py-1">
          {t('Reset')}
        </Button>
      </div>
      {message && (
        <p
          role="status"
          className={`text-xs ${!fieldError && state.success ? 'text-green-700' : 'text-red-600'}`}
        >
          {message}
        </p>
      )}
    </form>
  );
}
