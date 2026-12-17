'use client';

import {
  MEMBERSHIP_LABEL,
  STUDENT_STATUS_LABEL,
  type Membership,
  type StudentStatus,
} from '@libms/shared';
import { useT } from '@/lib/i18n/client';

const MEMBERSHIP_STYLE: Record<Membership, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  EXPIRING: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
  UPCOMING: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  EXPIRED: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  NO_SEAT: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400',
};

const pill = 'inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap';

/** Membership for an active student; Left or Blocked otherwise. */
export function StudentBadge({
  status,
  membership,
}: {
  status: StudentStatus;
  membership: Membership;
}) {
  const t = useT();
  if (status !== 'ACTIVE') {
    return (
      <span
        className={`${pill} ${status === 'BLOCKED' ? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' : MEMBERSHIP_STYLE.EXPIRED}`}
      >
        {t(STUDENT_STATUS_LABEL[status])}
      </span>
    );
  }
  return (
    <span className={`${pill} ${MEMBERSHIP_STYLE[membership]}`}>
      {t(MEMBERSHIP_LABEL[membership])}
    </span>
  );
}

/** Initials in a circle, or the photo (served by /files, signed-in only). */
export function StudentAvatar({
  id,
  name,
  hasPhoto,
  size = 'h-9 w-9',
}: {
  id: string;
  name: string;
  hasPhoto: boolean;
  size?: string;
}) {
  if (hasPhoto) {
    // A private, signed-in URL: next/image would fetch it without the user's cookie.
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/files/students/${id}/photo`}
        alt=""
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    );
  }
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
  return (
    <span
      className={`${size} inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300`}
    >
      {initials}
    </span>
  );
}
