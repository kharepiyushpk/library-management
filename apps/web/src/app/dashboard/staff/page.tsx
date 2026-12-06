import type { Metadata } from 'next';
import type { StaffMember } from '@libms/shared';
import { Card } from '@/components/ui/card';
import { AddStaffForm } from '@/features/staff/add-staff-form';
import { StaffTable } from '@/features/staff/staff-table';
import { apiFetch } from '@/lib/api';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';

export const metadata: Metadata = { title: 'Staff · Library Management' };

export default async function StaffPage() {
  const { user, token } = await requireSession();

  if (user.role !== 'OWNER' && user.role !== 'MANAGER') {
    return (
      <Card title="Staff">
        <p className="text-sm text-zinc-600">
          Only the owner or a manager can manage staff logins.
        </p>
      </Card>
    );
  }

  const [staff, branches] = await Promise.all([
    apiFetch<StaffMember[]>('/staff', { token }),
    getBranches(),
  ]);
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">Staff</h1>
      <Card title="Add a login">
        <AddStaffForm actorRole={user.role} branches={branches} />
      </Card>
      <Card title={`Logins (${staff.length})`}>
        <StaffTable actor={user} staff={staff} branches={branches} />
      </Card>
    </div>
  );
}
