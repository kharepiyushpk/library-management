import type { Metadata } from 'next';
import { SignupForm } from '@/features/auth/signup-form';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Create account · Library Management' };

export default async function SignupPage() {
  const t = await getT();
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">{t('Create your library account')}</h1>
      <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
        {t('You will be the owner of this library.')}
      </p>
      <SignupForm />
    </>
  );
}
