import type { Metadata } from 'next';
import Link from 'next/link';
import {
  STUDENT_FILTERS,
  STUDENT_FILTER_LABEL,
  listStudentsQuerySchema,
  type StudentFilter,
} from '@libms/shared';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { StudentTable } from '@/features/students/student-table';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches, getShifts } from '@/lib/setup-data';
import { getStudents } from '@/lib/student-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Students · Library Management' };

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';

export default async function StudentsPage({ searchParams }: PageProps<'/dashboard/students'>) {
  const t = await getT();
  const params = await searchParams;
  const [{ user }, branches] = await Promise.all([requireSession(), getBranches()]);
  // With one branch it is always that one, so the shift filter shows straight away.
  const branchId = branches.some((b) => b.id === one(params.branch))
    ? one(params.branch)
    : branches.length === 1
      ? branches[0]!.id
      : '';
  const parsed = listStudentsQuerySchema.safeParse({
    branchId,
    shiftId: branchId ? one(params.shift) : '',
    filter: one(params.filter),
    q: one(params.q),
    page: one(params.page) || '1',
  });
  const query = parsed.success ? parsed.data : listStudentsQuerySchema.parse({});
  const [page, shifts] = await Promise.all([
    getStudents(query),
    branchId ? getShifts(branchId) : Promise.resolve([]),
  ]);
  const pages = Math.max(1, Math.ceil(page.total / page.pageSize));

  /** This page's URL with some parameters changed (and the page reset unless given). */
  const href = (change: Record<string, string | number>) => {
    const next = new URLSearchParams();
    const current: Record<string, string> = {
      branch: branchId,
      shift: query.shiftId ?? '',
      filter: query.filter === 'all' ? '' : query.filter,
      q: query.q ?? '',
    };
    for (const [key, value] of Object.entries({ ...current, ...change }))
      if (value) next.set(key, String(value));
    const text = next.toString();
    return `/dashboard/students${text ? `?${text}` : ''}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Students')}
        actions={
          <div className="flex flex-wrap gap-2">
            {can.importStudents(user.role) && (
              <Link href="/dashboard/students/import" className={buttonClass('secondary')}>
                {t('Import from Excel')}
              </Link>
            )}
            <Link
              href={`/dashboard/students/new${branchId ? `?branch=${branchId}` : ''}`}
              className={buttonClass()}
            >
              {t('Admit a student')}
            </Link>
          </div>
        }
      />

      <Card>
        <form className="flex flex-wrap items-end gap-3" action="/dashboard/students">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t('Search')}</span>
            <input
              name="q"
              defaultValue={query.q}
              placeholder={t('Name, mobile or admission no.')}
              className="w-64 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            />
          </label>
          {branches.length > 1 && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t('Branch')}</span>
              <select
                name="branch"
                defaultValue={branchId}
                className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="">{t('All branches')}</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {branches.length === 1 && <input type="hidden" name="branch" value={branches[0]!.id} />}
          {shifts.length > 0 && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{t('Shift')}</span>
              <select
                name="shift"
                defaultValue={query.shiftId ?? ''}
                className="rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="">{t('All shifts')}</option>
                {shifts.map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {query.filter !== 'all' && <input type="hidden" name="filter" value={query.filter} />}
          <button
            type="submit"
            className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {t('Search')}
          </button>
        </form>

        <nav className="mt-4 flex flex-wrap gap-1" aria-label={t('Filter students')}>
          {STUDENT_FILTERS.map((filter: StudentFilter) => (
            <Link
              key={filter}
              href={href({ filter: filter === 'all' ? '' : filter })}
              aria-current={query.filter === filter ? 'page' : undefined}
              className={`rounded-full px-3 py-1 text-xs ${
                query.filter === filter
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300'
              }`}
            >
              {t(STUDENT_FILTER_LABEL[filter])}
            </Link>
          ))}
        </nav>
      </Card>

      <Card>
        <p className="mb-3 text-sm text-zinc-500">
          {t(page.total === 1 ? '{n} student' : '{n} students', { n: page.total })}
        </p>
        <StudentTable students={page.items} showBranch={branches.length > 1 && !branchId} />
        {pages > 1 && (
          <div className="mt-4 flex items-center gap-3 text-sm">
            {page.page > 1 && (
              <Link href={href({ page: page.page - 1 })} className="underline">
                {t('Previous')}
              </Link>
            )}
            <span className="text-zinc-500">
              Page {page.page} of {pages}
            </span>
            {page.page < pages && (
              <Link href={href({ page: page.page + 1 })} className="underline">
                {t('Next')}
              </Link>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
