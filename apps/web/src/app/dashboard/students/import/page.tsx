import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { ImportForm } from '@/features/students/import-form';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Import students · Library Management' };

/** Bulk admission from an Excel sheet (moving from a register or another app). */
export default async function ImportStudentsPage() {
  const t = await getT();
  const [{ user }, branches] = await Promise.all([requireSession(), getBranches()]);
  const active = branches.filter((b) => b.isActive);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        title={t('Import students from Excel')}
        description={t(
          'Add many students at once. They join without a seat and get no welcome message.',
        )}
        actions={
          <Link href="/dashboard/students" className="text-sm underline">
            {t('Back to students')}
          </Link>
        }
      />
      <Card>
        {!can.importStudents(user.role) ? (
          <p className="text-sm">{t('Only the owner and managers can import students.')}</p>
        ) : active.length === 0 ? (
          <p className="text-sm text-zinc-600">{t('Add a branch first.')}</p>
        ) : (
          <ImportForm branches={active} />
        )}
      </Card>
    </div>
  );
}
