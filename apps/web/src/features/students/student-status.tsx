'use client';

import { useState, useTransition } from 'react';
import type { StudentStatus } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { deleteStudentAction, setStudentStatusAction } from './actions';
import { useT } from '@/lib/i18n/client';

export function StudentStatusActions({
  id,
  name,
  status,
  canDelete,
}: {
  id: string;
  name: string;
  status: StudentStatus;
  canDelete: boolean;
}) {
  const t = useT();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const act = (work: () => Promise<{ error?: string }>) =>
    startTransition(async () => setError((await work()).error));

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap gap-2">
        {status !== 'ACTIVE' && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => act(() => setStudentStatusAction(id, 'ACTIVE'))}
          >
            {t('Make active')}
          </Button>
        )}
        {status === 'ACTIVE' && (
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() =>
              confirm(
                `Mark ${name} as left? Their seat is freed from tomorrow and later bookings are cancelled.`,
              ) && act(() => setStudentStatusAction(id, 'LEFT'))
            }
          >
            {t('Mark as left')}
          </Button>
        )}
        {status !== 'BLOCKED' && (
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              confirm(`Block ${name}? They keep their seat but cannot be booked again.`) &&
              act(() => setStudentStatusAction(id, 'BLOCKED'))
            }
          >
            {t('Block')}
          </Button>
        )}
        {canDelete && (
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              confirm(
                `Delete ${name} with all their bookings and files? This cannot be undone. To keep history, mark them as left.`,
              ) && act(() => deleteStudentAction(id))
            }
          >
            {t('Delete')}
          </Button>
        )}
      </div>
      {error && <Alert kind="error">{t(error)}</Alert>}
    </div>
  );
}
