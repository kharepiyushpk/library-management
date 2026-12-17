'use client';

import { PAYMENT_STATE_LABEL, type PaymentState } from '@libms/shared';
import { useT } from '@/lib/i18n/client';

const STYLE: Record<PaymentState, string> = {
  PAID: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  PARTIAL: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  UNPAID: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  OVERDUE: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  VOID: 'bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
};

export function PaymentStateBadge({ state }: { state: PaymentState }) {
  const t = useT();
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${STYLE[state]}`}
    >
      {t(PAYMENT_STATE_LABEL[state])}
    </span>
  );
}
