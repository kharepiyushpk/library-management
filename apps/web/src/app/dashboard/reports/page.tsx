import type { Metadata } from 'next';
import Link from 'next/link';
import {
  REPORT_DESCRIPTION,
  REPORT_HAS_PERIOD,
  REPORT_KINDS,
  REPORT_LABEL,
  formatDate,
  todayInIndia,
  type ReportKind,
} from '@libms/shared';
import { buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ChipLinks } from '@/components/ui/chips';
import { controlClass } from '@/components/ui/field';
import { Icon } from '@/components/ui/icons';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { PrintButton } from '@/features/reports/print-button';
import { formatCell } from '@/features/reports/format-cell';
import { ReportTable } from '@/features/reports/report-table';
import { getReport } from '@/lib/daily-data';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Reports · Library Management' };

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Collection, dues, occupancy and attendance reports, on screen, in Excel, or printed as PDF. */
export default async function ReportsPage({ searchParams }: PageProps<'/dashboard/reports'>) {
  const t = await getT();
  const params = await searchParams;
  const { user } = await requireSession();
  if (!can.viewReports(user.role)) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('Reports')} />
        <Card>
          <p className="text-sm">{t('Only the owner and managers can see reports.')}</p>
        </Card>
      </div>
    );
  }
  const kind: ReportKind = (REPORT_KINDS as readonly string[]).includes(one(params.kind))
    ? (one(params.kind) as ReportKind)
    : 'collection';
  const branches = await getBranches();
  const branchId = branches.some((b) => b.id === one(params.branch)) ? one(params.branch) : '';
  const today = todayInIndia();
  const period = REPORT_HAS_PERIOD[kind];
  const to = isDate(one(params.to)) ? one(params.to) : today;
  const from = period && isDate(one(params.from)) && one(params.from) <= to ? one(params.from) : '';

  const report = await getReport(kind, branchId, from, to);
  const query = new URLSearchParams();
  if (branchId) query.set('branchId', branchId);
  if (period) query.set('from', report.from);
  query.set('to', report.to);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Reports')}
        description={`${report.libraryName} · ${t(report.branchName)}`}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Link
              href={`/files/reports/${kind}?${query.toString()}`}
              className={buttonClass('secondary')}
              prefetch={false}
            >
              <Icon name="download" />
              {t('Excel')}
            </Link>
            <PrintButton />
          </div>
        }
      />

      <div className="print:hidden">
        <ChipLinks
          label={t('Report')}
          items={REPORT_KINDS.map((k) => ({
            href: `/dashboard/reports?kind=${k}${branchId ? `&branch=${branchId}` : ''}`,
            label: t(REPORT_LABEL[k]),
            current: k === kind,
          }))}
        />
      </div>

      <Card className="print:hidden">
        <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
          {t(REPORT_DESCRIPTION[kind])}
        </p>
        <form action="/dashboard/reports" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="kind" value={kind} />
          {branches.length > 1 && (
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              {t('Branch')}
              <select name="branch" defaultValue={branchId} className={`${controlClass} w-auto`}>
                <option value="">{t('All branches')}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {period && (
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              {t('From')}
              <input
                type="date"
                name="from"
                defaultValue={report.from}
                max={today}
                className={`${controlClass} w-auto`}
              />
            </label>
          )}
          {kind !== 'dues' && (
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              {period ? t('To') : t('Day')}
              <input
                type="date"
                name="to"
                defaultValue={report.to}
                className={`${controlClass} w-auto`}
              />
            </label>
          )}
          {kind !== 'dues' && (
            <button type="submit" className={buttonClass()}>
              {t('Show')}
            </button>
          )}
        </form>
      </Card>

      <section className="hidden print:block">
        <h1 className="text-lg font-semibold">
          {t('{kind} report', { kind: t(REPORT_LABEL[kind]) })}
        </h1>
        <p className="text-xs">
          {report.libraryName} · {t(report.branchName)} ·{' '}
          {report.from === report.to
            ? formatDate(report.to)
            : `${formatDate(report.from)} to ${formatDate(report.to)}`}
        </p>
      </section>

      <section
        aria-label={t('Summary')}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4"
      >
        {report.summary.map((s) => (
          <Stat key={s.label} label={t(s.label)} value={formatCell(s.value, s.type)} />
        ))}
      </section>

      <Card
        title={`${t('{kind} report', { kind: t(REPORT_LABEL[kind]) })} · ${
          report.from === report.to
            ? formatDate(report.to)
            : `${formatDate(report.from)} to ${formatDate(report.to)}`
        }`}
      >
        {report.truncated && (
          <p className="mb-3 text-sm text-amber-700">
            Only the first {report.rows.length.toLocaleString('en-IN')} rows are shown; pick a
            shorter period or one branch.
          </p>
        )}
        <ReportTable report={report} />
      </Card>
    </div>
  );
}
