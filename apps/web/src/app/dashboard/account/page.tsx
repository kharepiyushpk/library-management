import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';
import { ChangePasswordForm } from '@/features/auth/change-password-form';
import { requireSession } from '@/lib/session';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'My account · Library Management' };

export default async function AccountPage() {
  const t = await getT();
  const { user } = await requireSession();
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t('My account')}</h1>
      <Card title={t('Profile')}>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
          <dt className="text-zinc-500">{t('Name')}</dt>
          <dd>{user.name}</dd>
          <dt className="text-zinc-500">{t('Email')}</dt>
          <dd>{user.email ?? '—'}</dd>
          <dt className="text-zinc-500">{t('Mobile')}</dt>
          <dd>{user.phone ?? '—'}</dd>
        </dl>
      </Card>
      <Card title={t('Change password')}>
        <ChangePasswordForm />
      </Card>
    </div>
  );
}
