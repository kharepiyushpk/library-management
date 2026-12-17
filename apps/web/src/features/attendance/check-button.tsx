'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { checkInAction, checkOutAction, type CheckResult } from './actions';
import { useT } from '@/lib/i18n/client';

/** Check in / check out at the desk, with what to tell the student (fee due) right after. */
export function CheckButton({
  studentId,
  name,
  inside,
  size = 'sm',
}: {
  studentId: string;
  name: string;
  inside: boolean;
  size?: 'sm' | 'md';
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<CheckResult | null>(null);
  const run = () =>
    start(async () => {
      setResult(
        inside ? await checkOutAction(studentId, name) : await checkInAction(studentId, name),
      );
    });

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size={size}
        variant={inside ? 'secondary' : 'primary'}
        disabled={pending}
        onClick={run}
      >
        {pending ? t('Saving…') : inside ? t('Check out') : t('Check in')}
      </Button>
      <p role="status" aria-live="polite" className="max-w-56 text-right text-xs">
        {result?.error && <span className="text-red-600">{t(result.error)}</span>}
        {result?.success && <span className="text-emerald-700">{t(result.success)}</span>}
        {result?.warning && <span className="block text-amber-700">{t(result.warning)}</span>}
      </p>
    </div>
  );
}
