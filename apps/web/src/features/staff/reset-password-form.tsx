'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/button';
import { resetStaffPasswordAction } from './actions';

export function ResetPasswordForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(resetStaffPasswordAction.bind(null, id), {});
  const message = state.error ?? state.fieldErrors?.newPassword?.[0] ?? state.success;
  return (
    <form action={action} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          name="newPassword"
          type="password"
          placeholder="New password"
          aria-label="New password"
          autoComplete="new-password"
          className="w-36 rounded-md border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          required
        />
        <Button type="submit" variant="secondary" disabled={pending} className="px-3 py-1">
          Reset
        </Button>
      </div>
      {message && (
        <p className={`text-xs ${state.success ? 'text-green-700' : 'text-red-600'}`}>{message}</p>
      )}
    </form>
  );
}
