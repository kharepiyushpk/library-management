import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { getActivity } from '@/lib/fee-data';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Activity log · Library Management' };

const when = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});

/** Who did which money action, newest first. Owner: everything; manager: own branches. */
export default async function ActivityPage({ searchParams }: PageProps<'/dashboard/activity'>) {
  const t = await getT();
  const { page: pageParam } = await searchParams;
  const { user } = await requireSession();
  if (!can.viewActivity(user.role)) {
    return (
      <Card title={t('Activity log')}>
        <p className="text-sm">{t('Only the owner and managers can see the activity log.')}</p>
      </Card>
    );
  }
  const page = Math.max(1, Number(Array.isArray(pageParam) ? pageParam[0] : pageParam) || 1);
  const data = await getActivity('', page);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">{t('Activity log')}</h1>
      <Card>
        {data.items.length === 0 ? (
          <p className="text-sm text-zinc-500">{t('Nothing recorded yet.')}</p>
        ) : (
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-900">
            {data.items.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm"
              >
                <span>{entry.summary}</span>
                <span className="text-xs whitespace-nowrap text-zinc-500">
                  {entry.actorName ?? t('Removed user')}
                  {entry.branchName && ` · ${entry.branchName}`} ·{' '}
                  {when.format(new Date(entry.createdAt))}
                </span>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center gap-3 text-sm">
            {page > 1 && (
              <Link href={`/dashboard/activity?page=${page - 1}`} className="underline">
                {t('Newer')}
              </Link>
            )}
            <span className="text-zinc-500">
              Page {page} of {pages}
            </span>
            {page < pages && (
              <Link href={`/dashboard/activity?page=${page + 1}`} className="underline">
                {t('Older')}
              </Link>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
