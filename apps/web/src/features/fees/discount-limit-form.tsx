'use client';

import { useState, useTransition } from 'react';
import { paiseToRupeesInput } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { saveDiscountLimitAction } from './actions';

export function DiscountLimitForm({ limitPaise }: { limitPaise: number }) {
  const [value, setValue] = useState(paiseToRupeesInput(limitPaise));
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => setResult(await saveDiscountLimitAction(value)));
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Most a manager may discount per invoice (₹)</span>
        <input
          className="w-40 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : 'Save'}
      </Button>
      <p className="w-full text-xs text-zinc-500">
        0 = only you can give discounts. Staff can never give them.
      </p>
      {result.error && <Alert kind="error">{result.error}</Alert>}
      {result.success && <Alert kind="success">{result.success}</Alert>}
    </form>
  );
}
