import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/login-form';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Log in · Library Management' };

export default async function LoginPage() {
  const t = await getT();
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">{t('Log in')}</h1>
      <LoginForm />
    </>
  );
}
