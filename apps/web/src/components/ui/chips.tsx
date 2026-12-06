import Link from 'next/link';

/** A row of link "chips" for filters (branch, tab, bucket); the current one is dark. */
export function ChipLinks({
  items,
  label,
}: {
  items: { href: string; label: string; current: boolean; count?: number }[];
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? 'page' : undefined}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors ${
            item.current
              ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
              : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
          }`}
        >
          {item.label}
          {item.count !== undefined && (
            <span className={item.current ? 'opacity-70' : 'text-zinc-500'}>{item.count}</span>
          )}
        </Link>
      ))}
    </nav>
  );
}
