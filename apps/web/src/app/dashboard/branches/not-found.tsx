import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { getT } from '@/lib/i18n/server';

export default async function BranchNotFound() {
  const t = await getT();
  return (
    <Card title={t('Branch not available')}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t(
          'This branch does not exist, or you are not assigned to it. The owner can assign branches on the Staff page.',
        )}
      </p>
      <Link
        href="/dashboard/branches"
        className="mt-4 inline-block text-sm font-medium underline underline-offset-4"
      >
        {t('Back to branches')}
      </Link>
    </Card>
  );
}
