'use client';

import { useState, useTransition } from 'react';
import { feeSettingsSchema, paiseToRupeesInput } from '@libms/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { rupeeFields } from '@/lib/money-input';
import { useFormValidation } from '@/lib/use-form-validation';

const limitRupees = rupeeFields({ limit: 'managerDiscountLimitPaise' });
import { saveDiscountLimitAction } from './actions';
import { useT } from '@/lib/i18n/client';

export function DiscountLimitForm({ limitPaise }: { limitPaise: number }) {
  const t = useT();
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  const [pending, startTransition] = useTransition();
  const { formProps, validateSubmit, errorsFor } = useFormValidation(feeSettingsSchema, {
    ...limitRupees,
    toInput: (values) => limitRupees.toInput({ limit: values.limit?.trim() || '0' }),
  });
  const e = errorsFor();
  return (
    <form
      className="flex flex-col gap-3"
      {...formProps}
      onSubmit={(event) => {
        if (!validateSubmit(event)) return;
        event.preventDefault();
        const limit = String(new FormData(event.currentTarget).get('limit') ?? '');
        startTransition(async () => setResult(await saveDiscountLimitAction(limit)));
      }}
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-72">
          <TextField
            label={t('Most a manager may discount per invoice')}
            suffix="(₹)"
            name="limit"
            inputMode="decimal"
            defaultValue={paiseToRupeesInput(limitPaise)}
            errors={e.limit}
            hint={t('0 = only you can give discounts. Staff can never give them.')}
          />
        </div>
        <Button type="submit" disabled={pending} className="mt-7">
          {pending ? t('Saving…') : t('Save')}
        </Button>
      </div>
      {result.error && <Alert kind="error">{t(result.error)}</Alert>}
      {result.success && <Alert kind="success">{t(result.success)}</Alert>}
    </form>
  );
}
