'use client';

import { useActionState } from 'react';
import type { BranchSummary, StaffMember } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { setStaffBranchesAction } from './actions';

/** Owner only: tick the branches a manager or staff member works at. */
export function BranchAssignForm({
  member,
  branches,
}: {
  member: StaffMember;
  branches: BranchSummary[];
}) {
  const [state, action, pending] = useActionState(setStaffBranchesAction.bind(null, member.id), {});
  return (
    <form action={action} className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {branches.map((branch) => (
          <label key={branch.id} className="flex items-center gap-1 text-xs">
            <input
              type="checkbox"
              name="branchIds"
              value={branch.id}
              defaultChecked={member.branchIds.includes(branch.id)}
              className="size-3.5 accent-zinc-900"
            />
            {branch.name}
          </label>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="submit"
          variant="secondary"
          className="px-2 py-0.5 text-xs"
          disabled={pending}
        >
          Save branches
        </Button>
        {state.error && <span className="text-xs text-red-600">{state.error}</span>}
        {state.success && <span className="text-xs text-green-700">{state.success}</span>}
      </div>
    </form>
  );
}
