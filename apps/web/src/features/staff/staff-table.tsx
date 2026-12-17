import type { AuthUser, BranchSummary, StaffMember } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { ROLE_LABEL } from '@/lib/roles';
import { setStaffActiveAction } from './actions';
import { BranchAssignForm } from './branch-assign-form';
import { ResetPasswordForm } from './reset-password-form';
import { getT } from '@/lib/i18n/server';

/** Whether `actor` may change `member` (mirrors the API's rules). */
function canManage(actor: AuthUser, member: StaffMember) {
  if (member.id === actor.id || member.role === 'OWNER') return false;
  return actor.role === 'OWNER' || (actor.role === 'MANAGER' && member.role === 'STAFF');
}

export async function StaffTable({
  actor,
  staff,
  branches,
}: {
  actor: AuthUser;
  staff: StaffMember[];
  branches: BranchSummary[];
}) {
  const t = await getT();
  const branchName = new Map(branches.map((branch) => [branch.id, branch.name]));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
          <tr>
            <th className="py-2 pr-4 font-medium">{t('Name')}</th>
            <th className="py-2 pr-4 font-medium">{t('Role')}</th>
            <th className="py-2 pr-4 font-medium">{t('Login')}</th>
            <th className="py-2 pr-4 font-medium">{t('Branches')}</th>
            <th className="py-2 pr-4 font-medium">{t('Status')}</th>
            <th className="py-2 font-medium">{t('Actions')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {staff.map((member) => (
            <tr key={member.id} className="align-top">
              <td className="py-3 pr-4 font-medium">
                {member.name}
                {member.id === actor.id && <span className="ml-1 text-zinc-500">{t('(you)')}</span>}
              </td>
              <td className="py-3 pr-4">{t(ROLE_LABEL[member.role])}</td>
              <td className="py-3 pr-4 text-zinc-600 dark:text-zinc-400">
                {[member.email, member.phone].filter(Boolean).join(' · ')}
              </td>
              <td className="py-3 pr-4">
                {member.role === 'OWNER' ? (
                  <span className="text-zinc-500">{t('All')}</span>
                ) : actor.role === 'OWNER' && branches.length > 0 ? (
                  <BranchAssignForm member={member} branches={branches} />
                ) : (
                  member.branchIds
                    .map((id) => branchName.get(id) ?? t('Other branch'))
                    .join(', ') || <span className="text-amber-700">{t('None')}</span>
                )}
              </td>
              <td className="py-3 pr-4">
                <span className={member.isActive ? 'text-green-700' : 'text-zinc-500'}>
                  {member.isActive ? t('Active') : t('Disabled')}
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
                        {member.isActive ? t('Disable login') : t('Enable login')}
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
