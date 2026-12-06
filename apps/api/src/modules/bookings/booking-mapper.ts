import { formatTime, type Booking as BookingDto } from '@libms/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { fromDbDate } from '../../common/utils/dates.js';

/** What every booking query loads, so it can be shown without more lookups. */
export const BOOKING_INCLUDE = {
  student: { select: { name: true, admissionNo: true } },
  seat: { select: { label: true, floor: { select: { name: true } } } },
  shift: { select: { name: true } },
  plan: { select: { name: true } },
} satisfies Prisma.BookingInclude;

export type BookingRow = Prisma.BookingGetPayload<{
  include: typeof BOOKING_INCLUDE;
}>;

/** Bookings that count: ACTIVE ones and ones ENDED early (they still hold their days). */
export const COUNTED = {
  status: { not: 'CANCELLED' },
} as const satisfies Prisma.BookingWhereInput;

export function toBooking(booking: BookingRow): BookingDto {
  return {
    id: booking.id,
    studentId: booking.studentId,
    studentName: booking.student.name,
    admissionNo: booking.student.admissionNo,
    branchId: booking.branchId,
    seatId: booking.seatId,
    seatLabel: booking.seat.label,
    floorName: booking.seat.floor.name,
    shiftId: booking.shiftId,
    shiftName: booking.shift.name,
    startTime: formatTime(booking.startMinute),
    endTime: formatTime(booking.endMinute),
    planId: booking.planId,
    planName: booking.plan.name,
    startDate: fromDbDate(booking.startDate),
    endDate: fromDbDate(booking.endDate),
    status: booking.status,
    endedReason: booking.endedReason,
    previousBookingId: booking.previousBookingId,
  };
}
