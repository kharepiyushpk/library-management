'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { signupSchema } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { useFormValidation } from '@/lib/use-form-validation';
import { signupAction } from './actions';

export function SignupForm() {
  const [state, action, pending] = useActionState(signupAction, {});
  const { formProps, validateSubmit, errorsFor } = useFormValidation(signupSchema);
  const v = state.values ?? {};
  const e = errorsFor(state.fieldErrors);
  return (
    <form action={action} {...formProps} onSubmit={validateSubmit} className="flex flex-col gap-4">
      {state.error && <Alert kind="error">{state.error}</Alert>}
      <TextField
        label="Library name"
        name="libraryName"
        defaultValue={v.libraryName}
        errors={e.libraryName}
        required
      />
      <TextField
        label="Your name"
        name="ownerName"
        autoComplete="name"
        defaultValue={v.ownerName}
        errors={e.ownerName}
        required
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={v.email}
        errors={e.email}
      />
      <TextField
        label="Mobile number"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={v.phone}
        errors={e.phone}
        hint="Give an email, a mobile number, or both. Either can be used to log in."
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        errors={e.password}
        hint="At least 8 characters, with a letter and a number."
        required
      />
      <Button type="submit" disabled={pending}>
        {pending ? 'Creating account…' : 'Create account'}
      </Button>
      <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
        Already registered?{' '}
        <Link href="/login" className="font-medium underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
