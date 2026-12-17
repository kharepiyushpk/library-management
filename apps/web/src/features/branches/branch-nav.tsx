'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from '@/lib/i18n/client';

export function BranchNav({ branchId }: { branchId: string }) {
  const pathname = usePathname();
  const t = useT();
  const base = `/dashboard/branches/${branchId}`;
  const links = [
    { href: base, label: 'Details' },
    { href: `${base}/floors`, label: 'Floors & seats' },
    { href: `${base}/shifts`, label: 'Shifts' },
    { href: `${base}/plans`, label: 'Plans & fees' },
  ];
  return (
    <nav className="flex flex-wrap gap-1 border-b border-zinc-200 dark:border-zinc-800">
      {links.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              active
                ? 'border-zinc-900 font-medium dark:border-zinc-100'
                : 'border-transparent text-zinc-600 hover:text-zinc-900 dark:text-zinc-400'
            }`}
          >
            {t(link.label)}
          </Link>
        );
      })}
    </nav>
  );
}
