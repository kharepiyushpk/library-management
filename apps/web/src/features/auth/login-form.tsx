'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { loginSchema } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useT } from '@/lib/i18n/client';
import { useFormValidation } from '@/lib/use-form-validation';
import { loginAction } from './actions';

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  const { formProps, validateSubmit, errorsFor } = useFormValidation(loginSchema);
  const e = errorsFor(state.fieldErrors);
  const t = useT();
  return (
    <form action={action} {...formProps} onSubmit={validateSubmit} className="flex flex-col gap-4">
      {state.error && <Alert kind="error">{t(state.error)}</Alert>}
      <TextField
        label={t('Email or mobile number')}
        name="identifier"
        autoComplete="username"
        defaultValue={state.values?.identifier}
        errors={e.identifier}
        required
      />
      <TextField
        label={t('Password')}
        name="password"
        type="password"
        autoComplete="current-password"
        errors={e.password}
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? t('Logging in…') : t('Log in')}
      </Button>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        {t('New library?')}{' '}
        <Link href="/signup" className="font-medium underline">
          {t('Create an account')}
        </Link>
      </p>
    </form>
  );
}
