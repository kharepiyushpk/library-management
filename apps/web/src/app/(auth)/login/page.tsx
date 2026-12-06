import type { Metadata } from 'next';
import { LoginForm } from '@/features/auth/login-form';

export const metadata: Metadata = { title: 'Log in · Library Management' };

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Log in</h1>
      <LoginForm />
    </>
  );
}
