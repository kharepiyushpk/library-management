import type { Metadata } from 'next';
import Link from 'next/link';
import { todayInIndia } from '@libms/shared';
import { Card } from '@/components/ui/card';
import { AdmissionForm } from '@/features/students/admission-form';
import { getBranches, getPlans } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Admit a student · Library Management' };

export default async function NewStudentPage({
  searchParams,
}: PageProps<'/dashboard/students/new'>) {
  const t = await getT();
  const { branch } = await searchParams;
  const branches = (await getBranches()).filter((b) => b.isActive);
  if (branches.length === 0) {
    return (
      <Card title={t('Admit a student')}>
        <p className="text-sm">
          {t('Set up a branch with seats, shifts and plans first.')}{' '}
          <Link href="/dashboard/setup" className="underline">
            {t('Open the setup wizard')}
          </Link>
        </p>
      </Card>
    );
  }
  const current = branches.find((b) => b.id === branch) ?? branches[0]!;
  const plans = await getPlans(current.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{t('Admit a student')}</h1>
        <Link href="/dashboard/students" className="text-sm underline">
          {t('Back to students')}
        </Link>
      </div>
      {branches.length > 1 && (
        <nav className="flex flex-wrap gap-1" aria-label={t('Branch')}>
          {branches.map((b) => (
            <Link
              key={b.id}
              href={`/dashboard/students/new?branch=${b.id}`}
              aria-current={b.id === current.id ? 'page' : undefined}
              className={`rounded-full px-3 py-1 text-xs ${
                b.id === current.id
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              {b.name}
            </Link>
          ))}
        </nav>
      )}
      <Card title={branches.length > 1 ? current.name : undefined}>
        <AdmissionForm
          key={current.id}
          branchId={current.id}
          plans={plans}
          today={todayInIndia()}
        />
      </Card>
    </div>
  );
}
