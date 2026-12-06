import { formatTime, type Branch as BranchDto, type BranchSummary, type Holiday as HolidayDto } from '@libms/shared';
import type { Branch, Holiday } from '../../generated/prisma/client.js';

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
    closeTime: branch.closeMinute === null ? null : formatTime(branch.closeMinute),
    open24Hours: branch.open24Hours,
    rules: branch.rules,
    isActive: branch.isActive,
    createdAt: branch.createdAt.toISOString(),
  };
}

export function toBranchSummary(
  branch: Branch & { _count: { floors: number; seats: number; shifts: number; plans: number } },
): BranchSummary {
  return { ...toBranch(branch), counts: { ...branch._count } };
}

export function toHoliday(holiday: Holiday): HolidayDto {
  return {
    id: holiday.id,
    branchId: holiday.branchId,
    date: holiday.date.toISOString().slice(0, 10),
    name: holiday.name,
  };
}

/** "2026-12-25" → the Date Prisma stores in a DATE column. */
export function dateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
