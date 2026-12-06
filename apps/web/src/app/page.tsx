import Link from 'next/link';
import { Suspense } from 'react';
import { getHealth } from '@/lib/api';

async function SystemStatus() {
  const health = await getHealth();
  const rows = [
    { label: 'API', ok: health !== null },
    { label: 'Database', ok: health?.database === 'up' },
  ];
  return (
    <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {rows.map((row) => (
        <li key={row.label} className="flex items-center justify-between px-4 py-3">
          <span>{row.label}</span>
          <span className={row.ok ? 'text-green-600' : 'text-red-600'}>
            {row.ok ? 'Running' : 'Not reachable'}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-8 px-6 py-16">
      <div>
        <h1 className="text-3xl font-semibold">Library Management</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Seats, fees and students for self-study libraries.
        </p>
        <div className="mt-6 flex gap-3">
          <Link
            href="/signup"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900"
          >
            Create account
          </Link>
          <Link
            href="/login"
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium dark:border-zinc-700"
          >
            Log in
          </Link>
        </div>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-zinc-500">System status</h2>
        <Suspense fallback={<p className="text-zinc-500">Checking…</p>}>
          <SystemStatus />
        </Suspense>
      </section>
    </main>
  );
}
