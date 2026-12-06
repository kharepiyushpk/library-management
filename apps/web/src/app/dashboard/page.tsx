import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Overview · Library Management' };

const ROLE_LABEL = { OWNER: 'Owner', MANAGER: 'Manager', STAFF: 'Staff', STUDENT: 'Student' } as const;
const STATUS_LABEL = { TRIAL: 'Free trial', ACTIVE: 'Active', SUSPENDED: 'Suspended' } as const;

export default async function DashboardPage() {
  const { user, library } = await requireSession();
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
        <p className="text-zinc-600 dark:text-zinc-400">
          {library.name} · {ROLE_LABEL[user.role]} · {STATUS_LABEL[library.status]}
        </p>
      </div>
      <Card title="Coming next">
        <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700 dark:text-zinc-300">
          <li>Set up branches, floors, seats, shifts and plans (Sprint 2)</li>
          <li>Admit students and allot seats (Sprint 3)</li>
          <li>Record fees and see dues (Sprint 4)</li>
        </ul>
      </Card>
    </div>
  );
}
