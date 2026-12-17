'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { signupSchema } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { signupAction } from './actions';
import { useT } from '@/lib/i18n/client';

export function SignupForm() {
  const t = useT();
  const [state, action, pending] = useActionState(signupAction, {});
  const { formProps, validateSubmit, errorsFor } = useFormValidation(signupSchema);
  const v = state.values ?? {};
  const e = errorsFor(state.fieldErrors);
  return (
    <form action={action} {...formProps} onSubmit={validateSubmit} className="flex flex-col gap-4">
      {state.error && <Alert kind="error">{t(state.error)}</Alert>}
      <TextField
        label={t('Library name')}
        name="libraryName"
        defaultValue={v.libraryName}
        errors={e.libraryName}
        required
      />
      <TextField
        label={t('Your name')}
        name="ownerName"
        autoComplete="name"
        defaultValue={v.ownerName}
        errors={e.ownerName}
        required
      />
      <TextField
        label={t('Email')}
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={v.email}
        errors={e.email}
      />
      <TextField
        label={t('Mobile number')}
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={v.phone}
        errors={e.phone}
        hint={t('Give an email, a mobile number, or both. Either can be used to log in.')}
      />
      <TextField
        label={t('Password')}
        name="password"
        type="password"
        autoComplete="new-password"
        errors={e.password}
        hint={t('At least 8 characters, with a letter and a number.')}
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? t('Creating account…') : t('Create account')}
      </Button>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        {t('Already registered?')}{' '}
        <Link href="/login" className="font-medium underline">
          {t('Log in')}
        </Link>
      </p>
    </form>
  );
}
