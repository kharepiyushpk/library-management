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
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-16">
      <div>
        <h1 className="text-2xl font-semibold">Library Management</h1>
        <p className="mt-1 text-zinc-600 dark:text-zinc-400">
          Seats, fees and students for self-study libraries.
        </p>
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
