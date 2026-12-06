import Link from 'next/link';

const LINKS = [
  { href: '/dashboard', label: 'Overview' },
  { href: '/dashboard/students', label: 'Students' },
  { href: '/dashboard/seat-map', label: 'Seat map' },
  { href: '/dashboard/fees', label: 'Fees' },
  { href: '/dashboard/branches', label: 'Branches' },
  { href: '/dashboard/staff', label: 'Staff' },
  { href: '/dashboard/activity', label: 'Activity log' },
  { href: '/dashboard/account', label: 'My account' },
] as const;

export function DashboardNav() {
  return (
    <nav className="flex gap-1 md:flex-col">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="rounded-md px-3 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
