import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ATTENDANCE_VIEW_LABEL,
  ATTENDANCE_VIEWS,
  addDays,
  formatDate,
  formatMinutes,
  todayInIndia,
  type AttendanceView,
  type Visit,
} from '@libms/shared';
import { Badge } from '@/components/ui/badge';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipLinks } from '@/components/ui/chips';
import { controlClass } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { CheckButton } from '@/features/attendance/check-button';
import { getAttendanceDay } from '@/lib/daily-data';
import { getBranches } from '@/lib/setup-data';
import { getStudents } from '@/lib/student-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Attendance · Library Management' };

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' });

/** The desk's register: check students in and out, see who is inside, who came late, who is absent. */
export default async function AttendancePage({ searchParams }: PageProps<'/dashboard/attendance'>) {
  const t = await getT();
  const params = await searchParams;
  const branches = (await getBranches()).filter((b) => b.isActive);
  if (branches.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('Attendance')} />
        <Card>
          <p className="text-sm text-zinc-600">{t('No branch yet: set up your library first.')}</p>
        </Card>
      </div>
    );
  }
  const branch = branches.find((b) => b.id === one(params.branch)) ?? branches[0]!;
  const today = todayInIndia();
  const date = isDate(one(params.date)) && one(params.date) <= today ? one(params.date) : today;
  const isToday = date === today;
  const q = one(params.q).trim().slice(0, 100);
  const requested = one(params.view) as AttendanceView;
  const view: AttendanceView = (ATTENDANCE_VIEWS as readonly string[]).includes(requested)
    ? requested
    : isToday
      ? 'inside'
      : 'present';

  const [day, found] = await Promise.all([
    getAttendanceDay(branch.id, date),
    q && isToday
      ? getStudents({ branchId: branch.id, q, filter: 'all', page: 1, pageSize: 8 })
      : null,
  ]);
  const inside = day.visits.filter((v) => !v.checkOutAt);
  const insideIds = new Set(inside.map((v) => v.studentId));
  const cameCount = new Set(day.visits.map((v) => v.studentId)).size;
  const lateCount = new Set(day.visits.filter((v) => v.lateByMinutes > 0).map((v) => v.studentId))
    .size;

  const href = (change: Record<string, string>) => {
    const next = new URLSearchParams();
    const current: Record<string, string> = {
      branch: branches.length > 1 ? branch.id : '',
      date: isToday ? '' : date,
      view,
    };
    for (const [key, value] of Object.entries({ ...current, ...change }))
      if (value) next.set(key, value);
    const text = next.toString();
    return `/dashboard/attendance${text ? `?${text}` : ''}`;
  };
  const views = ATTENDANCE_VIEWS.filter((v) => v !== 'inside' || isToday);
  const counts: Record<AttendanceView, number> = {
    inside: inside.length,
    present: cameCount,
    absent: day.absent.length,
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Attendance')}
        description={`${branch.name} · ${isToday ? t('Today') : formatDate(date)}`}
        actions={
          <form className="flex items-end gap-2" action="/dashboard/attendance">
            {branches.length > 1 && <input type="hidden" name="branch" value={branch.id} />}
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              {t('Day')}
              <input
                type="date"
                name="date"
                defaultValue={date}
                max={today}
                className={`${controlClass} w-auto`}
              />
            </label>
            <button type="submit" className={buttonClass('secondary')}>
              {t('Show')}
            </button>
            {!isToday && (
              <Link href={href({ date: '', view: '' })} className={buttonClass('ghost')}>
                {t('Today')}
              </Link>
            )}
          </form>
        }
      />

      {branches.length > 1 && (
        <ChipLinks
          label={t('Branch')}
          items={branches.map((b) => ({
            href: `/dashboard/attendance?branch=${b.id}`,
            label: b.name,
            current: b.id === branch.id,
          }))}
        />
      )}

      <section aria-label={t('Summary')} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label={t('Seats booked')}
          value={day.bookedCount}
          detail="Students with a seat on this day"
        />
        <Stat
          label={t('Came')}
          value={cameCount}
          tone="good"
          detail={t('{n} late (more than 15 minutes)', { n: lateCount })}
        />
        <Stat label={t('Inside now')} value={isToday ? inside.length : '—'} />
        <Stat
          label={t('Absent')}
          value={day.absent.length}
          tone={day.absent.length ? 'warn' : 'plain'}
        />
      </section>

      {isToday && (
        <Card title={t('Check in a student')}>
          <form action="/dashboard/attendance" className="flex flex-wrap gap-2" role="search">
            {branches.length > 1 && <input type="hidden" name="branch" value={branch.id} />}
            <label htmlFor="attendance-q" className="sr-only">
              {t('Name, mobile or admission number')}
            </label>
            <div className="relative min-w-60 flex-1">
              <Icon
                name="search"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400"
              />
              <input
                id="attendance-q"
                name="q"
                defaultValue={q}
                placeholder={t('Name, mobile or admission no.')}
                autoComplete="off"
                autoFocus
                maxLength={100}
                className={`${controlClass} pl-9`}
              />
            </div>
            <button type="submit" className={buttonClass()}>
              {t('Find')}
            </button>
          </form>
          {found && (
            <ul className="mt-4 divide-y divide-zinc-100 dark:divide-zinc-900">
              {found.items.length === 0 && (
                <li className="py-2 text-sm text-zinc-500">No student matches “{q}”.</li>
              )}
              {found.items.map((student) => (
                <li
                  key={student.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3"
                >
                  <div className="text-sm">
                    <Link
                      href={`/dashboard/students/${student.id}`}
                      className="font-medium hover:underline"
                    >
                      {student.name}
                    </Link>{' '}
                    <span className="text-zinc-500">#{student.admissionNo}</span>
                    <p className="text-xs text-zinc-500">
                      {student.phone}
                      {student.currentBooking
                        ? ` · Seat ${student.currentBooking.seatLabel}, ${student.currentBooking.shiftName}`
                        : ' · No seat today'}
                    </p>
                  </div>
                  <CheckButton
                    studentId={student.id}
                    name={student.name}
                    inside={insideIds.has(student.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card>
        <ChipLinks
          label={t('Register')}
          items={views.map((v) => ({
            href: href({ view: v }),
            label: t(ATTENDANCE_VIEW_LABEL[v]),
            current: v === view,
            count: counts[v],
          }))}
        />
        <div className="mt-4 overflow-x-auto">
          {view === 'absent' ? (
            day.absent.length === 0 ? (
              <Empty>{t('Everyone with a seat came.')}</Empty>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-zinc-500 uppercase">
                  <tr className="border-b border-zinc-200 dark:border-zinc-800">
                    <th className="py-2 pr-4 font-medium">{t('Student')}</th>
                    <th className="py-2 pr-4 font-medium">{t('Mobile')}</th>
                    <th className="py-2 pr-4 font-medium">{t('Seat')}</th>
                    <th className="py-2 pr-4 font-medium">{t('Shift starts')}</th>
                    {isToday && <th className="py-2" />}
                  </tr>
                </thead>
                <tbody>
                  {day.absent.map((a) => (
                    <tr
                      key={a.studentId}
                      className="border-b border-zinc-100 last:border-0 dark:border-zinc-900"
                    >
                      <td className="py-2 pr-4">
                        <Link
                          href={`/dashboard/students/${a.studentId}`}
                          className="font-medium hover:underline"
                        >
                          {a.studentName}
                        </Link>{' '}
                        <span className="text-xs text-zinc-500">#{a.admissionNo}</span>
                      </td>
                      <td className="py-2 pr-4">
                        <a href={`tel:${a.phone}`} className="hover:underline">
                          {a.phone}
                        </a>
                      </td>
                      <td className="py-2 pr-4">
                        {a.seatLabel} · {a.shiftName}
                      </td>
                      <td className="py-2 pr-4">{a.startTime}</td>
                      {isToday && (
                        <td className="py-2 text-right">
                          <CheckButton
                            studentId={a.studentId}
                            name={a.studentName}
                            inside={false}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : (
            <VisitTable
              visits={view === 'inside' ? inside : day.visits}
              isToday={isToday}
              empty={
                view === 'inside'
                  ? t('Nobody is checked in right now.')
                  : t('Nobody came on this day.')
              }
            />
          )}
        </div>
      </Card>
      {!isToday && (
        <p className="text-xs text-zinc-500">
          {t('Visits nobody checked out are closed at 23:59 of their day (marked “auto”).')}{' '}
          <Link
            href={href({ date: addDays(date, 1) > today ? '' : addDays(date, 1) })}
            className="underline"
          >
            {t('Next day')}
          </Link>
        </p>
      )}
    </div>
  );
}

async function VisitTable({
  visits,
  isToday,
  empty,
}: {
  visits: Visit[];
  isToday: boolean;
  empty: string;
}) {
  const t = await getT();
  if (visits.length === 0) return <Empty>{empty}</Empty>;
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-zinc-500 uppercase">
        <tr className="border-b border-zinc-200 dark:border-zinc-800">
          <th className="py-2 pr-4 font-medium">{t('Student')}</th>
          <th className="py-2 pr-4 font-medium">{t('Seat')}</th>
          <th className="py-2 pr-4 font-medium">{t('In')}</th>
          <th className="py-2 pr-4 font-medium">{t('Out')}</th>
          {isToday && <th className="py-2" />}
        </tr>
      </thead>
      <tbody>
        {visits.map((v) => (
          <tr key={v.id} className="border-b border-zinc-100 last:border-0 dark:border-zinc-900">
            <td className="py-2 pr-4">
              <Link
                href={`/dashboard/students/${v.studentId}`}
                className="font-medium hover:underline"
              >
                {v.studentName}
              </Link>{' '}
              <span className="text-xs text-zinc-500">#{v.admissionNo}</span>
            </td>
            <td className="py-2 pr-4">{v.seatLabel ? `${v.seatLabel} · ${v.shiftName}` : '—'}</td>
            <td className="py-2 pr-4 whitespace-nowrap">
              {time.format(new Date(v.checkInAt))}{' '}
              {v.lateByMinutes > 0 && (
                <Badge tone="amber">{formatMinutes(v.lateByMinutes)} late</Badge>
              )}
            </td>
            <td className="py-2 pr-4 whitespace-nowrap">
              {v.checkOutAt ? (
                <>
                  {time.format(new Date(v.checkOutAt))} {v.autoClosed && <Badge>auto</Badge>}
                </>
              ) : (
                <Badge tone="green">{t('Inside')}</Badge>
              )}
            </td>
            {isToday && (
              <td className="py-2 text-right">
                {!v.checkOutAt && (
                  <CheckButton studentId={v.studentId} name={v.studentName} inside />
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-zinc-500">{children}</p>;
}
