import {
  formatTime,
  shiftDurationMinutes,
  type Shift as ShiftDto,
} from '@libms/shared';
import type { Shift } from '../../generated/prisma/client.js';

export function toShift(shift: Shift): ShiftDto {
  return {
    id: shift.id,
    branchId: shift.branchId,
    name: shift.name,
    startTime: formatTime(shift.startMinute),
    endTime: formatTime(shift.endMinute),
    startMinute: shift.startMinute,
    endMinute: shift.endMinute,
    durationMinutes: shiftDurationMinutes(shift),
    isActive: shift.isActive,
    sortOrder: shift.sortOrder,
  };
}
