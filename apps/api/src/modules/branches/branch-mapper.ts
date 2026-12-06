import {
  formatTime,
  type Branch as BranchDto,
  type BranchSummary,
  type Holiday as HolidayDto,
} from '@libms/shared';
import type { Branch, Holiday } from '../../generated/prisma/client.js';
import { fromDbDate } from '../../common/utils/dates.js';

export function toBranch(branch: Branch): BranchDto {
  return {
    id: branch.id,
    name: branch.name,
    address: branch.address,
    city: branch.city,
    pincode: branch.pincode,
    phone: branch.phone,
    email: branch.email,
    gstin: branch.gstin,
    openTime: branch.openMinute === null ? null : formatTime(branch.openMinute),
    closeTime:
      branch.closeMinute === null ? null : formatTime(branch.closeMinute),
    open24Hours: branch.open24Hours,
    rules: branch.rules,
    isActive: branch.isActive,
    createdAt: branch.createdAt.toISOString(),
  };
}

export function toBranchSummary(
  branch: Branch & {
    _count: { floors: number; seats: number; shifts: number; plans: number };
  },
): BranchSummary {
  return { ...toBranch(branch), counts: { ...branch._count } };
}

export function toHoliday(holiday: Holiday): HolidayDto {
  return {
    id: holiday.id,
    branchId: holiday.branchId,
    date: fromDbDate(holiday.date),
    name: holiday.name,
  };
}
