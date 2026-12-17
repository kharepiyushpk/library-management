import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ImportForm } from '@/features/students/import-form';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';

export const metadata: Metadata = { title: 'Import students · Library Management' };

/** Bulk admission from an Excel sheet (moving from a register or another app). */
export default async function ImportStudentsPage() {
  const [{ user }, branches] = await Promise.all([requireSession(), getBranches()]);
  const active = branches.filter((b) => b.isActive);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        title="Import students from Excel"
        description="Add many students at once. They join without a seat and get no welcome message."
        actions={
          <Link href="/dashboard/students" className="text-sm underline">
            Back to students
          </Link>
        }
      />
      <Card>
        {!can.importStudents(user.role) ? (
          <p className="text-sm">Only the owner and managers can import students.</p>
        ) : active.length === 0 ? (
          <p className="text-sm text-zinc-600">Add a branch first.</p>
        ) : (
          <ImportForm branches={active} />
        )}
      </Card>
    </div>
  );
}
