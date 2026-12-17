import type { Metadata } from 'next';
import Link from 'next/link';
import {
  PAYMENT_MODES,
  PAYMENT_MODE_LABEL,
  daysBetween,
  formatDate,
  formatRupees,
  type Dashboard,
} from '@libms/shared';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipLinks } from '@/components/ui/chips';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { getDashboard } from '@/lib/daily-data';
import { ROLE_LABEL, can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';
import type { T } from '@/lib/i18n/translate';

export const metadata: Metadata = { title: 'Overview · Library Management' };

const STATUS_LABEL = { TRIAL: 'Free trial', ACTIVE: 'Active', SUSPENDED: 'Suspended' } as const;

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';

/** "Cash ₹1,200 · UPI ₹800" */
function byMode(modes: Dashboard['collection']['todayByMode'] | null, t: T) {
  if (!modes) return null;
  const parts = PAYMENT_MODES.filter((mode) => modes[mode]).map(
    (mode) => `${t(PAYMENT_MODE_LABEL[mode])} ${formatRupees(modes[mode]!)}`,
  );
  return parts.length ? parts.join(' · ') : t('Nothing yet');
}

/** The owner's day at a glance: money, dues, seats, plans ending, who is inside. */
export default async function DashboardPage({ searchParams }: PageProps<'/dashboard'>) {
  const t = await getT();
  const params = await searchParams;
  const { user, library } = await requireSession();
  const branches = await getBranches();
  const greeting = (
    <PageHeader
      title={t('Namaste, {name}', { name: user.name.split(' ')[0] ?? '' })}
      description={`${library.name} · ${t(ROLE_LABEL[user.role])} · ${t(STATUS_LABEL[library.status])}`}
    />
  );

  if (branches.length === 0) {
    return (
      <div className="flex max-w-3xl flex-col gap-6">
        {greeting}
        <Card title={t('Set up your library')}>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
            {can.manageBranches(user.role)
              ? t('Add your branch, its seats, shifts and plans. It takes about 10 minutes.')
              : t(
                  'You are not assigned to any branch yet. Ask the owner to assign you on the Staff page.',
                )}
          </p>
          {can.manageBranches(user.role) && (
            <Link href="/dashboard/setup" className={buttonClass()}>
              {t('Start setup')}
            </Link>
          )}
        </Card>
      </div>
    );
  }

  const branchId = branches.some((b) => b.id === one(params.branch)) ? one(params.branch) : '';
  const data = await getDashboard(branchId);
  const incomplete = branches.filter(
    (b) => b.isActive && (b.counts.seats === 0 || b.counts.shifts === 0 || b.counts.plans === 0),
  );
  const shifts = data.occupancy.flatMap((branch) =>
    branch.shifts.map((shift) => ({ ...shift, branchName: branch.branchName })),
  );
  const many = data.occupancy.length > 1;

  return (
    <div className="flex flex-col gap-6">
      {greeting}

      {branches.length > 1 && (
        <ChipLinks
          label={t('Branch')}
          items={[{ id: '', name: t('All branches') }, ...branches].map((b) => ({
            href: b.id ? `/dashboard?branch=${b.id}` : '/dashboard',
            label: b.name,
            current: branchId === b.id,
          }))}
        />
      )}

      {incomplete.length > 0 && can.editLayout(user.role) && (
        <Card title={t('Finish setting up')}>
          <ul className="flex flex-col gap-1 text-sm">
            {incomplete.map((branch) => (
              <li key={branch.id}>
                {t('{branch} still needs {items}', {
                  branch: branch.name,
                  items: [
                    branch.counts.seats === 0 && t('seats'),
                    branch.counts.shifts === 0 && t('shifts'),
                    branch.counts.plans === 0 && t('plans'),
                  ]
                    .filter(Boolean)
                    .join(', '),
                })}
                {' · '}
                <Link
                  href={`/dashboard/setup?branch=${branch.id}&step=floors`}
                  className="font-medium underline underline-offset-4"
                >
                  {t('continue setup')}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section aria-label={t('Today')} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={t('Collected today')}
          value={formatRupees(data.collection.todayPaise)}
          detail={`${t(data.collection.todayCount === 1 ? '{n} payment' : '{n} payments', { n: data.collection.todayCount })} · ${byMode(data.collection.todayByMode, t)}`}
          tone="good"
        />
        {data.collection.monthPaise !== null ? (
          <Stat
            label={t('This month')}
            value={formatRupees(data.collection.monthPaise)}
            detail={byMode(data.collection.monthByMode, t)}
          />
        ) : (
          <Stat label={t('Students with a seat')} value={data.students.active} />
        )}
        <Stat
          label={t('Fees pending')}
          value={formatRupees(data.dues.totalPaise)}
          tone={data.dues.overduePaise > 0 ? 'bad' : 'plain'}
          detail={
            <Link href="/dashboard/fees?bucket=overdue" className="underline underline-offset-2">
              {t(data.dues.defaulters === 1 ? '{amount} overdue · {n} student' : '{amount} overdue · {n} students', {
                amount: formatRupees(data.dues.overduePaise),
                n: data.dues.defaulters,
              })}
            </Link>
          }
        />
        <Stat
          label={t('Inside now')}
          value={data.insideNow}
          detail={
            <Link href="/dashboard/attendance" className="underline underline-offset-2">
              {t('Open attendance')}
            </Link>
          }
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title={t('Seats taken today')} className="lg:col-span-3">
          {shifts.length === 0 ? (
            <p className="text-sm text-zinc-500">{t('No shifts yet.')}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {shifts.map((shift) => (
                <li key={shift.shiftId}>
                  <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">
                      {many && <span className="text-zinc-500">{shift.branchName} · </span>}
                      {shift.name}{' '}
                      <span className="font-normal text-zinc-500">
                        {shift.startTime}–{shift.endTime}
                      </span>
                    </span>
                    <span className="text-zinc-600 tabular-nums dark:text-zinc-400">
                      {shift.booked}/{shift.seats} · <strong>{t('{n} free', { n: shift.free })}</strong>
                    </span>
                  </div>
                  <div
                    className="h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={shift.percent}
                    aria-label={t('{shift}: {percent}% booked', { shift: shift.name, percent: shift.percent })}
                  >
                    <div
                      className={`h-full rounded-full ${shift.percent >= 90 ? 'bg-red-500' : shift.percent >= 60 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                      style={{ width: `${shift.percent}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t('Students')} className="lg:col-span-2">
          <dl className="grid grid-cols-3 gap-4 text-center">
            {[
              [t('With a seat'), data.students.active],
              [t('Joined this month'), data.students.admissionsThisMonth],
              [t('Left this month'), data.students.leftThisMonth],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md bg-zinc-50 p-3 dark:bg-zinc-900">
                <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
                <dt className="text-xs text-zinc-500">{label}</dt>
              </div>
            ))}
          </dl>
          <Link href="/dashboard/students/new" className={`${buttonClass()} mt-4 w-full`}>
            {t('Admit a student')}
          </Link>
        </Card>
      </div>

      <Card title={t('Plans ending in 7 days ({n})', { n: data.expiring.count })}>
        {data.expiring.items.length === 0 ? (
          <p className="text-sm text-zinc-500">
            {t('No plan ends in the next 7 days without a renewal.')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-zinc-500 uppercase">
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="py-2 pr-4 font-medium">{t('Student')}</th>
                  <th className="py-2 pr-4 font-medium">{t('Mobile')}</th>
                  <th className="py-2 pr-4 font-medium">{t('Seat')}</th>
                  <th className="py-2 font-medium">{t('Ends')}</th>
                </tr>
              </thead>
              <tbody>
                {data.expiring.items.map((item) => {
                  const days = daysBetween(data.today, item.endDate);
                  return (
                    <tr
                      key={item.bookingId}
                      className="border-b border-zinc-100 last:border-0 dark:border-zinc-900"
                    >
                      <td className="py-2 pr-4">
                        <Link
                          href={`/dashboard/students/${item.studentId}`}
                          className="font-medium hover:underline"
                        >
                          {item.studentName}
                        </Link>{' '}
                        <span className="text-xs text-zinc-500">#{item.admissionNo}</span>
                      </td>
                      <td className="py-2 pr-4">
                        <a href={`tel:${item.phone}`} className="hover:underline">
                          {item.phone}
                        </a>
                      </td>
                      <td className="py-2 pr-4">
                        {item.seatLabel} · {item.shiftName}
                      </td>
                      <td className="py-2 whitespace-nowrap">
                        {formatDate(item.endDate)}{' '}
                        <span className={days <= 1 ? 'text-red-600' : 'text-zinc-500'}>
                          ({days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`})
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {data.expiring.count > data.expiring.items.length && (
              <Link
                href="/dashboard/students?filter=expiring"
                className="mt-3 inline-block text-sm underline"
              >
                See all {data.expiring.count}
              </Link>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
