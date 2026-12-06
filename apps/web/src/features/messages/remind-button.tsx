'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { remindInvoiceAction } from './actions';

/** Sends one fee reminder on WhatsApp for an invoice (at most once a day; the server checks). */
export function RemindButton({ invoiceId }: { invoiceId: string }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<{ error?: string; success?: string } | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant="secondary"
        disabled={pending || Boolean(result?.success)}
        onClick={() => start(async () => setResult(await remindInvoiceAction(invoiceId)))}
      >
        {pending ? 'Sending…' : result?.success ? 'Sent' : 'Remind'}
      </Button>
      {result?.error && (
        <p role="status" className="max-w-48 text-right text-xs text-red-600">
          {result.error}
        </p>
      )}
    </div>
  );
}
