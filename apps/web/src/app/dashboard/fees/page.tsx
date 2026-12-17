import type { Metadata } from 'next';
import Link from 'next/link';
import {
  DUE_BUCKETS,
  DUE_BUCKET_LABEL,
  PAYMENT_MODES,
  PAYMENT_MODE_LABEL,
  formatDate,
  formatInvoiceNo,
  formatReceiptNo,
  formatRupees,
  todayInIndia,
  type DueBucket,
} from '@libms/shared';
import { Card } from '@/components/ui/card';
import { DiscountLimitForm } from '@/features/fees/discount-limit-form';
import { RemindButton } from '@/features/messages/remind-button';
import { getDues, getFeeSettings, getPayments } from '@/lib/fee-data';
import { requireSession } from '@/lib/session';
import { getBranches } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Fees · Library Management' };

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';
const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const control =
  'rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900';
const chip = (active: boolean) =>
  `rounded-full px-3 py-1 text-xs ${
    active
      ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300'
  }`;

/** Dues to chase (overdue, today, next 7 days) and money collected. */
export default async function FeesPage({ searchParams }: PageProps<'/dashboard/fees'>) {
  const t = await getT();
  const params = await searchParams;
  const { user } = await requireSession();
  const branches = await getBranches();
  const branchId = branches.some((b) => b.id === one(params.branch)) ? one(params.branch) : '';
  const view = one(params.view) === 'collection' ? 'collection' : 'dues';
  const bucket = (DUE_BUCKETS as readonly string[]).includes(one(params.bucket))
    ? (one(params.bucket) as DueBucket)
    : 'overdue';
  const page = Math.max(1, Number(one(params.page)) || 1);
  const today = todayInIndia();
  const staff = user.role === 'STAFF';
  const from = !staff && isDate(one(params.from)) ? one(params.from) : today;
  const to = !staff && isDate(one(params.to)) ? one(params.to) : today;

  const href = (change: Record<string, string | number>) => {
    const next = new URLSearchParams();
    const current: Record<string, string> = { branch: branchId, view, bucket, from, to };
    for (const [key, value] of Object.entries({ ...current, ...change }))
      if (value) next.set(key, String(value));
    return `/dashboard/fees?${next}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">{t('Fees')}</h1>
      <nav className="flex flex-wrap items-center gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {(['dues', 'collection'] as const).map((tab) => (
          <Link
            key={tab}
            href={href({ view: tab, page: '' })}
            aria-current={view === tab ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              view === tab
                ? 'border-zinc-900 font-medium dark:border-zinc-100'
                : 'border-transparent text-zinc-600 dark:text-zinc-400'
            }`}
          >
            {tab === 'dues' ? t('Dues') : staff ? "Today's collection" : t('Collection')}
          </Link>
        ))}
        {branches.length > 1 && (
          <span className="ml-auto flex flex-wrap gap-1 pb-1">
            {[{ id: '', name: t('All branches') }, ...branches].map((b) => (
              <Link
                key={b.id}
                href={href({ branch: b.id, page: '' })}
                className={chip(b.id === branchId)}
              >
                {b.name}
              </Link>
            ))}
          </span>
        )}
      </nav>

      {view === 'dues' ? (
        <Dues
          branchId={branchId}
          bucket={bucket}
          page={page}
          href={href}
          showBranch={branches.length > 1 && !branchId}
        />
      ) : (
        <Collection branchId={branchId} from={from} to={to} page={page} href={href} staff={staff} />
      )}

      {user.role === 'OWNER' && (
        <Card title={t('Discount limit for managers')}>
          <DiscountLimitForm limitPaise={(await getFeeSettings()).managerDiscountLimitPaise} />
        </Card>
      )}
    </div>
  );
}

async function Dues({
  branchId,
  bucket,
  page,
  href,
  showBranch,
}: {
  branchId: string;
  bucket: DueBucket;
  page: number;
  href: (change: Record<string, string | number>) => string;
  showBranch: boolean;
}) {
  const t = await getT();
  const dues = await getDues(branchId, bucket, page);
  const pages = Math.max(1, Math.ceil(dues.total / dues.pageSize));
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1" aria-label={t('Dues')}>
          {DUE_BUCKETS.map((b) => (
            <Link
              key={b}
              href={href({ bucket: b, page: '' })}
              aria-current={b === bucket ? 'page' : undefined}
              className={chip(b === bucket)}
            >
              {t(DUE_BUCKET_LABEL[b])}
            </Link>
          ))}
        </nav>
        <p className="text-sm">
          {t(dues.total === 1 ? '{n} invoice' : '{n} invoices', { n: dues.total })} ·{' '}
          <strong className="text-red-700 dark:text-red-400">{formatRupees(dues.duePaise)}</strong>{' '}
          {t('due')}
        </p>
      </div>
      {dues.items.length === 0 ? (
        <p className="text-sm text-zinc-500">{t('Nothing here.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs text-zinc-500 uppercase dark:border-zinc-800">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('Student')}</th>
                <th className="py-2 pr-4 font-medium">{t('Mobile')}</th>
                <th className="py-2 pr-4 font-medium">{t('Invoice')}</th>
                <th className="py-2 pr-4 font-medium">{t('Due date')}</th>
                <th className="py-2 pr-4 text-right font-medium">{t('Paid')}</th>
                <th className="py-2 pr-4 text-right font-medium">{t('Due')}</th>
                {showBranch && <th className="py-2 pr-4 font-medium">{t('Branch')}</th>}
                <th className="py-2">
                  <span className="sr-only">{t('WhatsApp reminder')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
              {dues.items.map((d) => (
                <tr key={d.invoiceId}>
                  <td className="py-2 pr-4">
                    <Link
                      href={`/dashboard/students/${d.studentId}`}
                      className="font-medium hover:underline"
                    >
                      {d.studentName}
                    </Link>
                    <span className="ml-2 text-xs text-zinc-500">#{d.admissionNo}</span>
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">
                    <a href={`tel:${d.phone}`} className="hover:underline">
                      {d.phone}
                    </a>
                  </td>
                  <td className="py-2 pr-4">{formatInvoiceNo(d.invoiceNo)}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">
                    {formatDate(d.dueDate)}
                    {d.daysOverdue > 0 && (
                      <span className="ml-2 text-xs font-medium text-red-700 dark:text-red-400">
                        {t('{n} days late', { n: d.daysOverdue })}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-right">{formatRupees(d.paidPaise)}</td>
                  <td className="py-2 pr-4 text-right font-medium">{formatRupees(d.duePaise)}</td>
                  {showBranch && (
                    <td className="py-2 pr-4 text-zinc-600 dark:text-zinc-400">{d.branchName}</td>
                  )}
                  <td className="py-2 text-right">
                    <RemindButton invoiceId={d.invoiceId} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={dues.page} pages={pages} href={href} />
    </Card>
  );
}

async function Collection({
  branchId,
  from,
  to,
  page,
  href,
  staff,
}: {
  branchId: string;
  from: string;
  to: string;
  page: number;
  href: (change: Record<string, string | number>) => string;
  staff: boolean;
}) {
  const t = await getT();
  const data = await getPayments(branchId, from, to, page);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <Card>
      {!staff && (
        <form action="/dashboard/fees" className="mb-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="view" value="collection" />
          {branchId && <input type="hidden" name="branch" value={branchId} />}
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t('From')}</span>
            <input type="date" name="from" defaultValue={data.from} className={control} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{t('To')}</span>
            <input type="date" name="to" defaultValue={data.to} className={control} />
          </label>
          <button type="submit" className={`${control} font-medium hover:bg-zinc-50`}>
            {t('Show')}
          </button>
        </form>
      )}
      <div className="mb-4 flex flex-wrap gap-6 text-sm">
        <p>
          <span className="text-xs text-zinc-500">
            {t('Collected')}{' '}
            {data.from === data.to
              ? `on ${formatDate(data.from)}`
              : `${formatDate(data.from)} to ${formatDate(data.to)}`}
          </span>
          <br />
          <strong className="text-xl">{formatRupees(data.collectedPaise)}</strong>
        </p>
        {PAYMENT_MODES.filter((m) => data.byMode[m]).map((m) => (
          <p key={m}>
            <span className="text-xs text-zinc-500">{t(PAYMENT_MODE_LABEL[m])}</span>
            <br />
            <strong className="text-base">{formatRupees(data.byMode[m]!)}</strong>
          </p>
        ))}
      </div>
      {data.items.length === 0 ? (
        <p className="text-sm text-zinc-500">{t('No payments in this period.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-xs text-zinc-500 uppercase dark:border-zinc-800">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('Receipt')}</th>
                <th className="py-2 pr-4 font-medium">{t('Date')}</th>
                <th className="py-2 pr-4 font-medium">{t('Student')}</th>
                <th className="py-2 pr-4 font-medium">{t('Mode')}</th>
                <th className="py-2 pr-4 font-medium">{t('By')}</th>
                <th className="py-2 text-right font-medium">{t('Amount')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
              {data.items.map((p) => (
                <tr key={p.id} className={p.voided ? 'text-zinc-400 line-through' : ''}>
                  <td className="py-2 pr-4">
                    <Link href={`/receipts/${p.id}`} target="_blank" className="hover:underline">
                      {formatReceiptNo(p.receiptNo)}
                    </Link>
                  </td>
                  <td className="py-2 pr-4 whitespace-nowrap">{formatDate(p.paidOn)}</td>
                  <td className="py-2 pr-4">
                    <Link href={`/dashboard/students/${p.studentId}`} className="hover:underline">
                      {p.studentName}
                    </Link>
                  </td>
                  <td className="py-2 pr-4">
                    {t(PAYMENT_MODE_LABEL[p.mode])}
                    {p.reference && <span className="text-xs text-zinc-500"> · {p.reference}</span>}
                  </td>
                  <td className="py-2 pr-4 text-zinc-600 dark:text-zinc-400">
                    {p.receivedByName ?? '—'}
                  </td>
                  <td className="py-2 text-right font-medium">{formatRupees(p.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={data.page} pages={pages} href={href} />
    </Card>
  );
}

async function Pager({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (change: Record<string, string | number>) => string;
}) {
  const t = await getT();
  if (pages <= 1) return null;
  return (
    <div className="mt-4 flex items-center gap-3 text-sm">
      {page > 1 && (
        <Link href={href({ page: page - 1 })} className="underline">
          {t('Previous')}
        </Link>
      )}
      <span className="text-zinc-500">
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link href={href({ page: page + 1 })} className="underline">
          {t('Next')}
        </Link>
      )}
    </div>
  );
}
