'use client';

import { useState, useTransition } from 'react';
import type { AdminLibrary } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { setLibraryStatusAction, type StatusResult } from './actions';

/** Suspend / activate one library, asking first before a suspension (it signs everyone out). */
export function StatusButton({
  library,
}: {
  library: Pick<AdminLibrary, 'id' | 'name' | 'status'>;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<StatusResult | null>(null);
  const suspended = library.status === 'SUSPENDED';

  const run = () => {
    if (
      !suspended &&
      !window.confirm(
        `Suspend ${library.name}? Its owner and staff are signed out and cannot log in.`,
      )
    ) {
      return;
    }
    start(async () => {
      setResult(
        await setLibraryStatusAction(library.id, library.name, suspended ? 'ACTIVE' : 'SUSPENDED'),
      );
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant={suspended ? 'secondary' : 'danger'}
        disabled={pending}
        onClick={run}
      >
        {pending ? 'Saving…' : suspended ? 'Activate' : 'Suspend'}
      </Button>
      <p role="status" aria-live="polite" className="max-w-48 text-right text-xs">
        {result?.error && <span className="text-red-600">{result.error}</span>}
        {result?.success && <span className="text-emerald-700">{result.success}</span>}
      </p>
    </div>
  );
}
