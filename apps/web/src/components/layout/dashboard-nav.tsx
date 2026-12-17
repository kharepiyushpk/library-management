'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import type { Role } from '@libms/shared';
import { Icon, type IconName } from '@/components/ui/icons';
import { useT } from '@/lib/i18n/client';

interface NavLink {
  href: string;
  label: string;
  icon: IconName;
  /** Roles that see it; all when left out. */
  roles?: readonly Role[];
}

const MANAGERS = ['OWNER', 'MANAGER'] as const;

const SECTIONS: { title: string; links: NavLink[] }[] = [
  {
    title: 'Daily work',
    links: [
      { href: '/dashboard', label: 'Overview', icon: 'home' },
      { href: '/dashboard/attendance', label: 'Attendance', icon: 'attendance' },
      { href: '/dashboard/students', label: 'Students', icon: 'students' },
      { href: '/dashboard/fees', label: 'Fees', icon: 'fees' },
      { href: '/dashboard/seat-map', label: 'Seat map', icon: 'seats' },
      { href: '/dashboard/messages', label: 'Messages', icon: 'messages', roles: MANAGERS },
      { href: '/dashboard/reports', label: 'Reports', icon: 'reports', roles: MANAGERS },
    ],
  },
  {
    title: 'Library',
    links: [
      { href: '/dashboard/branches', label: 'Branches', icon: 'branches' },
      { href: '/dashboard/staff', label: 'Staff', icon: 'staff', roles: MANAGERS },
      { href: '/dashboard/activity', label: 'Activity log', icon: 'activity', roles: MANAGERS },
      { href: '/dashboard/account', label: 'My account', icon: 'account' },
    ],
  },
];

/** The page a link stands for is open (Overview only on its own page). */
function isCurrent(pathname: string, href: string) {
  return href === '/dashboard' ? pathname === href : pathname.startsWith(href);
}

/** Side menu on wide screens; a menu button on phones. */
export function DashboardNav({
  role,
  platformAdmin = false,
}: {
  role: Role;
  platformAdmin?: boolean;
}) {
  const pathname = usePathname();
  const t = useT();
  const [openOn, setOpenOn] = useState<string | null>(null);
  // Open only on the page where it was opened: following a link closes it.
  const open = openOn === pathname;

  return (
    <>
      <button
        type="button"
        className="inline-flex items-center gap-2 self-start rounded-md border border-zinc-300 px-3 py-1.5 text-sm md:hidden dark:border-zinc-700"
        aria-expanded={open}
        aria-controls="dashboard-nav"
        onClick={() => setOpenOn(open ? null : pathname)}
      >
        <Icon name={open ? 'close' : 'menu'} />
        {t('Menu')}
      </button>
      <nav
        id="dashboard-nav"
        aria-label={t('Main')}
        className={`${open ? 'flex' : 'hidden'} flex-col gap-5 md:flex`}
      >
        {SECTIONS.map((section) => {
          const links = [
            ...section.links.filter((link) => !link.roles || link.roles.includes(role)),
            ...(platformAdmin && section.title === 'Library'
              ? [{ href: '/dashboard/admin', label: t('Platform admin'), icon: 'shield' as const }]
              : []),
          ];
          return (
            <div key={section.title} className="flex flex-col gap-0.5">
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                {t(section.title)}
              </p>
              {links.map((link) => {
                const current = isCurrent(pathname, link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={current ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${
                      current
                        ? 'bg-zinc-900 font-medium text-white dark:bg-white dark:text-zinc-900'
                        : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900'
                    }`}
                  >
                    <Icon name={link.icon} />
                    {t(link.label)}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
    </>
  );
}
