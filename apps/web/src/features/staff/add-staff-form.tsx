'use client';

import { useActionState } from 'react';
import type { Role } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField, TextField } from '@/components/ui/field';
import { createStaffAction } from './actions';

export function AddStaffForm({ actorRole }: { actorRole: Role }) {
  const [state, action, pending] = useActionState(createStaffAction, {});
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        {state.error && <Alert kind="error">{state.error}</Alert>}
        {state.success && <Alert kind="success">{state.success}</Alert>}
      </div>
      <TextField label="Name" name="name" defaultValue={v.name} errors={e.name} required />
      <SelectField label="Role" name="role" defaultValue={v.role ?? 'STAFF'} errors={e.role}>
        <option value="STAFF">Staff</option>
        {actorRole === 'OWNER' && <option value="MANAGER">Manager</option>}
      </SelectField>
      <TextField label="Email" name="email" type="email" defaultValue={v.email} errors={e.email} />
      <TextField label="Mobile number" name="phone" type="tel" defaultValue={v.phone} errors={e.phone} />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        errors={e.password}
        hint="At least 8 characters. Share it with them; they can change it later."
        required
      />
      <div className="flex items-end">
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? 'Adding…' : 'Add login'}
        </Button>
      </div>
    </form>
  );
}
