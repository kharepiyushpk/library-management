import { z } from 'zod';
import { PLAN_DURATION_UNITS } from '../constants/setup.js';
import { booleanField, idField, intField, paiseField } from './common.js';

const planName = z.string().trim().min(1, 'Enter a name').max(60, 'Too long');

/** Up to 366 days, or up to 24 months for long offers. */
const durationRule = (v: { durationUnit?: string; durationCount?: number }) =>
  v.durationUnit === undefined ||
  v.durationCount === undefined ||
  v.durationCount <= (v.durationUnit === 'DAY' ? 366 : 24);
const durationMessage = { message: 'At most 366 days or 24 months', path: ['durationCount'] };

/** All amounts are in paise (₹1 = 100). */
export const createPlanSchema = z
  .object({
    name: planName,
    shiftId: idField,
    durationUnit: z.enum(PLAN_DURATION_UNITS),
    durationCount: intField(1, 366, 'Duration'),
    pricePaise: paiseField('Price'),
    admissionFeePaise: paiseField('Admission fee').default(0),
    securityDepositPaise: paiseField('Security deposit').default(0),
    lockerFeePaise: paiseField('Locker fee').default(0),
  })
  .refine(durationRule, durationMessage);
export type CreatePlanInput = z.input<typeof createPlanSchema>;

export const updatePlanSchema = z
  .object({
    name: planName.optional(),
    shiftId: idField.optional(),
    durationUnit: z.enum(PLAN_DURATION_UNITS).optional(),
    durationCount: intField(1, 366, 'Duration').optional(),
    pricePaise: paiseField('Price').optional(),
    admissionFeePaise: paiseField('Admission fee').optional(),
    securityDepositPaise: paiseField('Security deposit').optional(),
    lockerFeePaise: paiseField('Locker fee').optional(),
    isActive: booleanField.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: 'Nothing to update' })
  .refine(durationRule, durationMessage);
export type UpdatePlanInput = z.input<typeof updatePlanSchema>;
