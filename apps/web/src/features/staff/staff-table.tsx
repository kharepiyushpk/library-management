import type { AuthUser, StaffMember } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { setStaffActiveAction } from './actions';
import { ResetPasswordForm } from './reset-password-form';

const ROLE_LABEL = { OWNER: 'Owner', MANAGER: 'Manager', STAFF: 'Staff', STUDENT: 'Student' } as const;

/** Whether `actor` may change `member` (mirrors the API's rules). */
function canManage(actor: AuthUser, member: StaffMember) {
  if (member.id === actor.id || member.role === 'OWNER') return false;
  return actor.role === 'OWNER' || (actor.role === 'MANAGER' && member.role === 'STAFF');
}

export function StaffTable({ actor, staff }: { actor: AuthUser; staff: StaffMember[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
          <tr>
            <th className="py-2 pr-4 font-medium">Name</th>
            <th className="py-2 pr-4 font-medium">Role</th>
            <th className="py-2 pr-4 font-medium">Login</th>
            <th className="py-2 pr-4 font-medium">Status</th>
            <th className="py-2 font-medium">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {staff.map((member) => (
            <tr key={member.id} className="align-top">
              <td className="py-3 pr-4 font-medium">
                {member.name}
                {member.id === actor.id && <span className="ml-1 text-zinc-500">(you)</span>}
              </td>
              <td className="py-3 pr-4">{ROLE_LABEL[member.role]}</td>
              <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-400">
                {[member.email, member.phone].filter(Boolean).join(' · ')}
              </td>
              <td className="py-3 pr-4">
                <span className={member.isActive ? 'text-green-700' : 'text-zinc-500'}>
                  {member.isActive ? 'Active' : 'Disabled'}
                </span>
              </td>
              <td className="py-3">
                {canManage(actor, member) ? (
                  <div className="flex flex-col gap-2">
                    <form action={setStaffActiveAction.bind(null, member.id, !member.isActive)}>
                      <Button
                        type="submit"
                        variant={member.isActive ? 'danger' : 'secondary'}
                        className="px-3 py-1"
                      >
                        {member.isActive ? 'Disable login' : 'Enable login'}
                      </Button>
                    </form>
                    {member.isActive && <ResetPasswordForm id={member.id} />}
                  </div>
                ) : (
                  <span className="text-zinc-400">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
