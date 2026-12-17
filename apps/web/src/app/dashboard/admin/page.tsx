import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatDate, type AdminLibrary } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { controlClass } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { StatusButton } from '@/features/admin/status-button';
import { getAdminLibraries } from '@/lib/daily-data';
import { requireSession } from '@/lib/session';

export const metadata: Metadata = { title: 'Platform admin · Library Management' };

const MAX_SHOWN = 100;

const STATUS_STYLE: Record<AdminLibrary['status'], string> = {
  TRIAL: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  ACTIVE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  SUSPENDED: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
};

/** For the people running the service: every library signed up, how much it is used, suspend. */
export default async function PlatformAdminPage({ searchParams }: PageProps<'/dashboard/admin'>) {
  const session = await requireSession();
  if (!session.platformAdmin) notFound();
  const [libraries, params] = await Promise.all([getAdminLibraries(), searchParams]);
  const q = (typeof params.q === 'string' ? params.q : '').trim().toLowerCase();
  const matching = q
    ? libraries.filter((l) =>
        [l.name, l.ownerName, l.ownerEmail, l.ownerPhone].some((v) => v?.toLowerCase().includes(q)),
      )
    : libraries;
  const shown = matching.slice(0, MAX_SHOWN);
  const active = libraries.filter((l) => l.status !== 'SUSPENDED').length;
  const students = libraries.reduce((sum, l) => sum + l.activeStudents, 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Platform admin"
        description="All libraries on the service. Suspending one signs its owner and staff out at once."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Libraries" value={String(libraries.length)} />
        <Stat label="Not suspended" value={String(active)} />
        <Stat label="Active students (all)" value={String(students)} />
      </div>
      <form className="flex max-w-md gap-2" role="search">
        <input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Library, owner, email or mobile"
          aria-label="Search libraries"
          className={controlClass}
        />
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <Card className="overflow-x-auto p-0!">
        {shown.length === 0 ? (
          <p className="p-6 text-sm text-zinc-600">
            {q ? 'No library matches.' : 'No libraries yet.'}
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-500 uppercase dark:bg-zinc-900">
              <tr>
                <th className="px-4 py-2 font-medium">Library</th>
                <th className="px-4 py-2 font-medium">Owner</th>
                <th className="px-4 py-2 text-right font-medium">Branches</th>
                <th className="px-4 py-2 text-right font-medium">Students</th>
                <th className="px-4 py-2 text-right font-medium">Staff</th>
                <th className="px-4 py-2 font-medium">Last payment</th>
                <th className="px-4 py-2 text-right font-medium">Messages (month)</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-t border-zinc-100 align-top dark:border-zinc-900">
                  <td className="px-4 py-3">
                    <div className="font-medium">{l.name}</div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                      <span
                        className={`rounded px-1.5 py-0.5 font-medium ${STATUS_STYLE[l.status]}`}
                      >
                        {l.status.toLowerCase()}
                      </span>
                      since {formatDate(l.createdAt.slice(0, 10))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{l.ownerName ?? '—'}</div>
                    <div className="text-xs text-zinc-500">
                      {[l.ownerPhone, l.ownerEmail].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{l.branches}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {l.activeStudents}
                    <span className="text-xs text-zinc-500"> / {l.students}</span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{l.staff}</td>
                  <td className="px-4 py-3">
                    {l.lastPaymentOn ? formatDate(l.lastPaymentOn.slice(0, 10)) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{l.messagesThisMonth}</td>
                  <td className="px-4 py-3">
                    {l.id !== session.library.id && <StatusButton library={l} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {matching.length > shown.length && (
        <p className="text-sm text-zinc-600">
          Showing {shown.length} of {matching.length}. Search to narrow the list.
        </p>
      )}
    </div>
  );
}
