import type { Metadata } from 'next';
import Link from 'next/link';
import {
  MESSAGE_KINDS,
  MESSAGE_KIND_LABEL,
  MESSAGE_STATUSES,
  MESSAGE_STATUS_LABEL,
  MESSAGE_TEMPLATES,
  type MessageKind,
  type MessageStatus,
} from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ChipLinks } from '@/components/ui/chips';
import { PageHeader } from '@/components/ui/page-header';
import { Stat } from '@/components/ui/stat';
import { NoticeForm } from '@/features/messages/notice-form';
import { MessagingSettingsForm } from '@/features/messages/settings-form';
import { getMessages, getMessagingSettings } from '@/lib/daily-data';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranches, getShifts } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Messages · Library Management' };

const one = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';
const when = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Kolkata',
});
const STATUS_TONE: Record<MessageStatus, BadgeTone> = {
  QUEUED: 'blue',
  SENT: 'green',
  FAILED: 'red',
  SKIPPED: 'gray',
};
const TABS = ['log', 'notice', 'settings'] as const;
const TAB_LABEL = { log: 'Sent messages', notice: 'Send a notice', settings: 'Reminder settings' };

/** WhatsApp messages: what went out, notices to students, and when reminders go. */
export default async function MessagesPage({ searchParams }: PageProps<'/dashboard/messages'>) {
  const t = await getT();
  const params = await searchParams;
  const { user } = await requireSession();
  if (!can.viewMessages(user.role)) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('Messages')} />
        <Card>
          <p className="text-sm">{t('Only the owner and managers can see messages.')}</p>
        </Card>
      </div>
    );
  }
  const tab = (TABS as readonly string[]).includes(one(params.tab))
    ? (one(params.tab) as (typeof TABS)[number])
    : 'log';
  const status = (MESSAGE_STATUSES as readonly string[]).includes(one(params.status))
    ? one(params.status)
    : '';
  const kind = (MESSAGE_KINDS as readonly string[]).includes(one(params.kind))
    ? one(params.kind)
    : '';
  const page = Math.max(1, Number(one(params.page)) || 1);
  const student = /^[0-9a-f-]{36}$/i.test(one(params.student)) ? one(params.student) : '';

  const [settings, branches] = await Promise.all([getMessagingSettings(), getBranches()]);
  const href = (change: Record<string, string>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ tab, status, kind, student, ...change }))
      if (value && !(key === 'tab' && value === 'log')) next.set(key, value);
    const text = next.toString();
    return `/dashboard/messages${text ? `?${text}` : ''}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('Messages')}
        description={t('WhatsApp fee reminders, receipts and notices to students.')}
      />
      {settings.driver !== 'live' && (
        <Alert kind="warning">
          WhatsApp is not connected on this server (MESSAGING_DRIVER={settings.driver}): messages
          are recorded here but not delivered. See the README to connect the WhatsApp Cloud API.
        </Alert>
      )}
      <ChipLinks
        label={t('Messages')}
        items={TABS.map((one) => ({
          href: href({ tab: one, status: '', kind: '', page: '', student: '' }),
          label: t(TAB_LABEL[one]),
          current: one === tab,
        }))}
      />

      {tab === 'log' && (
        <Log status={status} kind={kind} student={student} page={page} href={href} />
      )}

      {tab === 'notice' && (
        <Card title={t('Send a notice')}>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
            {t('Holidays, rule changes, timings. Students who turned messages off are skipped.')}
          </p>
          <NoticeForm
            branches={branches.filter((b) => b.isActive)}
            shifts={(await Promise.all(branches.map((b) => getShifts(b.id))))
              .flat()
              .filter((s) => s.isActive)}
          />
        </Card>
      )}

      {tab === 'settings' && (
        <>
          <Card title={t('Reminder settings')}>
            <MessagingSettingsForm settings={settings} editable={can.messageSettings(user.role)} />
          </Card>
          <Card title={t('WhatsApp templates')}>
            <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
              {t(
                'WhatsApp needs each message approved once as a template in WhatsApp Manager, with these names, in English (en) and Hindi (hi).',
              )}
            </p>
            <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-900">
              {MESSAGE_KINDS.map((k) => (
                <li key={k} className="py-2">
                  <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs dark:bg-zinc-800">
                    {MESSAGE_TEMPLATES[k].name}
                  </code>{' '}
                  <span className="text-zinc-500">{t(MESSAGE_KIND_LABEL[k])}</span>
                  <p className="mt-1 text-zinc-700 dark:text-zinc-300">
                    {MESSAGE_TEMPLATES[k].text.EN}
                  </p>
                  <p className="mt-1 text-zinc-700 dark:text-zinc-300" lang="hi">
                    {MESSAGE_TEMPLATES[k].text.HI}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {MESSAGE_TEMPLATES[k].params.map((p, i) => `{{${i + 1}}} ${p}`).join(' · ')}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

async function Log({
  status,
  kind,
  student,
  page,
  href,
}: {
  status: string;
  kind: string;
  student: string;
  page: number;
  href: (change: Record<string, string>) => string;
}) {
  const t = await getT();
  const data = await getMessages('', status, kind, page, student);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <>
      <section aria-label={t('Today')} className="grid gap-4 sm:grid-cols-3">
        <Stat label={t('Sent today')} value={data.today.SENT} tone="good" />
        <Stat label={t('Waiting')} value={data.today.QUEUED} />
        <Stat
          label={t('Failed today')}
          value={data.today.FAILED}
          tone={data.today.FAILED ? 'bad' : 'plain'}
        />
      </section>
      <Card>
        <div className="flex flex-col gap-3">
          {student && (
            <p className="text-sm">
              Showing one student&apos;s messages.{' '}
              <Link href={href({ student: '', page: '' })} className="underline">
                {t('Show everyone')}
              </Link>
            </p>
          )}
          <ChipLinks
            label={t('Status')}
            items={[
              { href: href({ status: '', page: '' }), label: 'All', current: !status },
              ...MESSAGE_STATUSES.map((s) => ({
                href: href({ status: s, page: '' }),
                label: t(MESSAGE_STATUS_LABEL[s]),
                current: status === s,
              })),
            ]}
          />
          <ChipLinks
            label={t('Kind')}
            items={[
              { href: href({ kind: '', page: '' }), label: t('All kinds'), current: !kind },
              ...MESSAGE_KINDS.map((k) => ({
                href: href({ kind: k, page: '' }),
                label: t(MESSAGE_KIND_LABEL[k]),
                current: kind === k,
              })),
            ]}
          />
        </div>
        {data.items.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500">{t('No messages yet.')}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-zinc-500 uppercase">
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="py-2 pr-4 font-medium">{t('When')}</th>
                  <th className="py-2 pr-4 font-medium">{t('To')}</th>
                  <th className="py-2 pr-4 font-medium">{t('Message')}</th>
                  <th className="py-2 font-medium">{t('Status')}</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((m) => (
                  <tr
                    key={m.id}
                    className="border-b border-zinc-100 align-top last:border-0 dark:border-zinc-900"
                  >
                    <td className="py-2 pr-4 text-xs whitespace-nowrap text-zinc-500">
                      {when.format(new Date(m.createdAt))}
                      <br />
                      {m.sentByName ? `by ${m.sentByName}` : 'automatic'}
                    </td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {m.studentId ? (
                        <Link
                          href={`/dashboard/students/${m.studentId}`}
                          className="font-medium hover:underline"
                        >
                          {m.studentName}
                        </Link>
                      ) : (
                        <span className="text-zinc-500">{t('Removed student')}</span>
                      )}
                      <p className="text-xs text-zinc-500">{m.to}</p>
                    </td>
                    <td className="py-2 pr-4">
                      <Badge>{t(MESSAGE_KIND_LABEL[m.kind as MessageKind])}</Badge>
                      <p className="mt-1 max-w-xl text-zinc-700 dark:text-zinc-300">{m.body}</p>
                    </td>
                    <td className="py-2">
                      <Badge tone={STATUS_TONE[m.status]}>
                        {t(MESSAGE_STATUS_LABEL[m.status])}
                      </Badge>
                      {m.error && <p className="mt-1 max-w-48 text-xs text-red-600">{m.error}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center gap-3 text-sm">
            {page > 1 && (
              <Link href={href({ page: String(page - 1) })} className="underline">
                {t('Newer')}
              </Link>
            )}
            <span className="text-zinc-500">
              Page {page} of {pages}
            </span>
            {page < pages && (
              <Link href={href({ page: String(page + 1) })} className="underline">
                {t('Older')}
              </Link>
            )}
          </div>
        )}
      </Card>
    </>
  );
}
