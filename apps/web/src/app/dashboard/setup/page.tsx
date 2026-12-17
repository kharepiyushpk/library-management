import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { BranchForm } from '@/features/branches/branch-form';
import { AddFloorForm } from '@/features/floors/add-floor-form';
import { AddPlanForm } from '@/features/plans/add-plan-form';
import { PlanTable } from '@/features/plans/plan-table';
import { AddShiftForm, ShiftPresetsForm } from '@/features/shifts/shift-forms';
import { ShiftTable } from '@/features/shifts/shift-table';
import { can } from '@/lib/roles';
import { requireSession } from '@/lib/session';
import { getBranch, getBranches, getFloors, getPlans, getShifts } from '@/lib/setup-data';
import { getT } from '@/lib/i18n/server';

export const metadata: Metadata = { title: 'Setup wizard · Library Management' };

const STEPS = [
  { key: 'branch', label: 'Branch' },
  { key: 'floors', label: 'Floors & seats' },
  { key: 'shifts', label: 'Shifts' },
  { key: 'plans', label: 'Plans & fees' },
] as const;
type Step = (typeof STEPS)[number]['key'];

async function Stepper({ current, branchId }: { current: Step; branchId?: string }) {
  const t = await getT();
  const currentIndex = STEPS.findIndex((step) => step.key === current);
  return (
    <ol className="flex flex-wrap gap-2 text-sm">
      {STEPS.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        const label = (
          <>
            <span
              className={`flex size-6 items-center justify-center rounded-full text-xs ${
                active || done
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
                  : 'bg-zinc-200 text-zinc-600 dark:bg-zinc-800'
              }`}
            >
              {done ? '✓' : index + 1}
            </span>
            <span className={active ? 'font-medium' : 'text-zinc-600 dark:text-zinc-400'}>
              {t(step.label)}
            </span>
          </>
        );
        return (
          <li key={step.key} className="flex items-center gap-2">
            {branchId && step.key !== 'branch' ? (
              <Link
                href={`/dashboard/setup?branch=${branchId}&step=${step.key}`}
                className="flex items-center gap-2"
                aria-current={active ? 'step' : undefined}
              >
                {label}
              </Link>
            ) : (
              <span className="flex items-center gap-2">{label}</span>
            )}
            {index < STEPS.length - 1 && <span className="text-zinc-300">—</span>}
          </li>
        );
      })}
    </ol>
  );
}

function NextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900"
    >
      {children}
    </Link>
  );
}

/**
 * Guided first-time setup: branch → floors with seats → shifts → plans. Every step uses the same
 * forms as the branch pages; the URL (?branch=…&step=…) keeps the place, so it can be left and resumed.
 */
export default async function SetupPage({ searchParams }: PageProps<'/dashboard/setup'>) {
  const t = await getT();
  const { user } = await requireSession();
  const query = await searchParams;
  const branchId = typeof query.branch === 'string' ? query.branch : undefined;
  const requested = typeof query.step === 'string' ? query.step : 'floors';
  const step: Step =
    branchId && STEPS.some((s) => s.key === requested) ? (requested as Step) : 'branch';

  if (!can.editLayout(user.role)) {
    return (
      <Card title={t('Setup wizard')}>
        <p className="text-sm text-zinc-600">
          {t('Only the owner or a manager can set up a branch.')}
        </p>
      </Card>
    );
  }

  if (step === 'branch') {
    const branches = await getBranches();
    return (
      <div className="flex max-w-4xl flex-col gap-6">
        <h1 className="text-2xl font-semibold">{t('Set up your library')}</h1>
        <Stepper current="branch" />
        {branches.length > 0 && (
          <Card title={t('Continue with a branch')}>
            <ul className="flex flex-col gap-2 text-sm">
              {branches.map((branch) => (
                <li key={branch.id}>
                  <Link
                    href={`/dashboard/setup?branch=${branch.id}&step=floors`}
                    className="font-medium underline underline-offset-4"
                  >
                    {branch.name}
                  </Link>{' '}
                  <span className="text-zinc-500">
                    · {t('{seats} seats, {shifts} shifts, {plans} plans', branch.counts)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {can.manageBranches(user.role) && (
          <Card title={branches.length ? t('Or add a new branch') : t('Step 1: your branch')}>
            <BranchForm next="setup" />
          </Card>
        )}
      </div>
    );
  }

  const branch = await getBranch(branchId!);
  const base = `/dashboard/setup?branch=${branch.id}`;

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">{t('Set up {branch}', { branch: branch.name })}</h1>
        <p className="text-sm text-zinc-500">
          {t('{floors} floors · {seats} seats · {shifts} shifts · {plans} plans', branch.counts)}
        </p>
      </div>
      <Stepper current={step} branchId={branch.id} />
      {step === 'floors' && <FloorsStep branchId={branch.id} next={`${base}&step=shifts`} />}
      {step === 'shifts' && <ShiftsStep branchId={branch.id} next={`${base}&step=plans`} />}
      {step === 'plans' && (
        <PlansStep
          branchId={branch.id}
          canSetPrices={can.setPrices(user.role)}
          done={`/dashboard/branches/${branch.id}/floors`}
        />
      )}
    </div>
  );
}

async function FloorsStep({ branchId, next }: { branchId: string; next: string }) {
  const t = await getT();
  const floors = await getFloors(branchId);
  return (
    <>
      {floors.length > 0 && (
        <Card title={t('Floors added')}>
          <ul className="text-sm">
            {floors.map((floor) => (
              <li key={floor.id}>
                <span className="font-medium">{floor.name}</span> ·{' '}
                {t('{rows} × {cols} grid · {seats} seats', {
                  rows: floor.rows,
                  cols: floor.cols,
                  seats: floor.seats.length,
                })}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-zinc-500">
            {t('Fine-tune seats (AC, cabins, lockers, aisles) on the branch’s Floors page later.')}
          </p>
        </Card>
      )}
      <Card
        title={
          floors.length
            ? t('Add another floor or hall')
            : t('Step 2: a floor or hall and its seats')
        }
      >
        <AddFloorForm
          branchId={branchId}
          suggestedName={floors.length ? `Floor ${floors.length + 1}` : t('Ground floor')}
        />
      </Card>
      {floors.length > 0 && <NextLink href={next}>{t('Next: shifts →')}</NextLink>}
    </>
  );
}

async function ShiftsStep({ branchId, next }: { branchId: string; next: string }) {
  const t = await getT();
  const shifts = await getShifts(branchId);
  return (
    <>
      <Card title={t('Step 3: pick the shifts you sell')}>
        <ShiftPresetsForm branchId={branchId} existingNames={shifts.map((shift) => shift.name)} />
      </Card>
      <Card title={t('Custom shift')}>
        <AddShiftForm branchId={branchId} />
      </Card>
      {shifts.length > 0 && (
        <Card title={t('Shifts added')}>
          <ShiftTable shifts={shifts} canEdit />
        </Card>
      )}
      {shifts.length > 0 && <NextLink href={next}>{t('Next: plans →')}</NextLink>}
    </>
  );
}

async function PlansStep({
  branchId,
  canSetPrices,
  done,
}: {
  branchId: string;
  canSetPrices: boolean;
  done: string;
}) {
  const t = await getT();
  const [plans, shifts] = await Promise.all([getPlans(branchId), getShifts(branchId)]);
  return (
    <>
      {canSetPrices ? (
        <Card title={t('Step 4: plans and fees')}>
          <AddPlanForm branchId={branchId} shifts={shifts} />
        </Card>
      ) : (
        <Card title={t('Step 4: plans and fees')}>
          <p className="text-sm text-zinc-600">
            {t('Only the owner sets prices. Ask the owner to add plans.')}
          </p>
        </Card>
      )}
      {plans.length > 0 && (
        <Card title={t('Plans added')}>
          <PlanTable plans={plans} canEdit={canSetPrices} />
        </Card>
      )}
      {plans.length > 0 && <NextLink href={done}>{t('Finish: see the seat map →')}</NextLink>}
    </>
  );
}
