'use client';

import { useActionState, useTransition } from 'react';
import { formatRupees, paiseToRupeesInput, type Plan } from '@libms/shared';
import { Button } from '@/components/ui/button';
import { deletePlanAction, setPlanActiveAction, updatePlanPriceAction } from './actions';

function duration(plan: Plan): string {
  const unit = plan.durationUnit === 'DAY' ? 'day' : 'month';
  return `${plan.durationCount} ${unit}${plan.durationCount === 1 ? '' : 's'}`;
}

function PriceForm({ plan }: { plan: Plan }) {
  const [state, action, pending] = useActionState(updatePlanPriceAction.bind(null, plan.id), {});
  return (
    <form action={action} className="flex items-center gap-1">
      <span className="text-zinc-500">₹</span>
      <input
        name="price"
        defaultValue={paiseToRupeesInput(plan.pricePaise)}
        inputMode="decimal"
        aria-label={`Price of ${plan.name}`}
        className="w-20 rounded-md border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
      />
      <Button type="submit" variant="secondary" className="px-2 py-1 text-xs" disabled={pending}>
        Save
      </Button>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

export function PlanTable({ plans, canEdit }: { plans: Plan[]; canEdit: boolean }) {
  const [pending, startTransition] = useTransition();
  if (plans.length === 0) return <p className="text-sm text-zinc-500">No plans yet.</p>;

  function run(call: () => Promise<{ error?: string }>) {
    startTransition(async () => {
      const result = await call();
      if (result.error) window.alert(result.error);
    });
  }

  const money = (paise: number) => (paise ? formatRupees(paise) : '—');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
          <tr>
            <th className="py-2 pr-4 font-medium">Plan</th>
            <th className="py-2 pr-4 font-medium">Shift</th>
            <th className="py-2 pr-4 font-medium">Duration</th>
            <th className="py-2 pr-4 font-medium">Price</th>
            <th className="py-2 pr-4 font-medium">Admission</th>
            <th className="py-2 pr-4 font-medium">Deposit</th>
            <th className="py-2 pr-4 font-medium">Locker</th>
            {canEdit && <th className="py-2 font-medium">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-900">
          {plans.map((plan) => (
            <tr key={plan.id} className={plan.isActive ? '' : 'text-zinc-400'}>
              <td className="py-3 pr-4 font-medium">
                {plan.name}
                {!plan.isActive && <span className="ml-1 text-xs">(off)</span>}
              </td>
              <td className="py-3 pr-4">{plan.shiftName}</td>
              <td className="py-3 pr-4">{duration(plan)}</td>
              <td className="py-3 pr-4">
                {canEdit ? <PriceForm plan={plan} /> : formatRupees(plan.pricePaise)}
              </td>
              <td className="py-3 pr-4">{money(plan.admissionFeePaise)}</td>
              <td className="py-3 pr-4">{money(plan.securityDepositPaise)}</td>
              <td className="py-3 pr-4">{money(plan.lockerFeePaise)}</td>
              {canEdit && (
                <td className="flex gap-2 py-3">
                  <Button
                    type="button"
                    variant="secondary"
                    className="px-2 py-1 text-xs"
                    disabled={pending}
                    onClick={() => run(() => setPlanActiveAction(plan.id, !plan.isActive))}
                  >
                    {plan.isActive ? 'Switch off' : 'Switch on'}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    className="px-2 py-1 text-xs"
                    disabled={pending}
                    onClick={() => {
                      if (window.confirm(`Delete ${plan.name}?`))
                        run(() => deletePlanAction(plan.id));
                    }}
                  >
                    Delete
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
