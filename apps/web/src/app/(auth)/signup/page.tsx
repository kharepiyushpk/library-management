import type { Metadata } from 'next';
import { SignupForm } from '@/features/auth/signup-form';

export const metadata: Metadata = { title: 'Create account · Library Management' };

export default function SignupPage() {
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Create your library account</h1>
      <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
        You will be the owner of this library.
      </p>
      <SignupForm />
    </>
  );
}
