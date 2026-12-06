import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EXPIRING_DAYS,
  addDays,
  daysBetween,
  formatDate,
  planEndDate,
  shiftsOverlap,
  todayInIndia,
  type AuthUser,
  type Booking,
  type Occupancy,
  type OccupancySeat,
} from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import {
  isExclusionViolation,
  retryOnWriteConflict,
} from '../../common/utils/prisma-errors.js';
import type {
  BookingEndReason,
  Prisma,
  Seat,
  Student,
} from '../../generated/prisma/client.js';
import { BranchAccess } from '../branches/branch-access.service.js';
import { FeesService } from '../fees/fees.service.js';
import { toSeat } from '../floors/floor-mapper.js';
import { toShift } from '../shifts/shift-mapper.js';
import {
  BOOKING_INCLUDE,
  COUNTED,
  toBooking,
  type BookingRow,
} from './booking-mapper.js';

type Tx = Prisma.TransactionClient;

export interface BookingRequest {
  planId: string;
  seatId: string;
  startDate: string;
}

/** A booking about to be written; dates are "YYYY-MM-DD". */
interface NewBooking {
  studentId: string;
  branchId: string;
  seatId: string;
  shiftId: string;
  planId: string;
  startDate: string;
  endDate: string;
  startMinute: number;
  endMinute: number;
  previousBookingId?: string;
}

const RACE_MESSAGE =
  'That seat was just booked by someone else. Refresh and try again.';

/**
 * Seats for students. The clash rule (a seat, or a student, never has two bookings that share a day
 * and a minute of the day) is checked here first for a clear message, and enforced by the database
 * (exclusion constraints) so two people booking at the same moment cannot both win.
 */
@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
    private readonly fees: FeesService,
  ) {}

  async create(
    actor: AuthUser,
    studentId: string,
    request: BookingRequest,
  ): Promise<Booking> {
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, libraryId: actor.libraryId },
    });
    if (!student) throw new NotFoundException('Student not found');
    await this.access.require(actor, student.branchId, 'view');
    return toBooking(
      await this.transaction((tx) => this.book(tx, actor, student, request)),
    );
  }

  /** Books a plan's shift on a seat from `startDate` for the plan's duration. Also used by admission. */
  async book(
    tx: Tx,
    actor: AuthUser,
    student: Student,
    request: BookingRequest,
  ): Promise<BookingRow> {
    if (student.status !== 'ACTIVE') {
      throw new ConflictException(
        `${student.name} is marked ${student.status.toLowerCase()}; make them active first`,
      );
    }
    const plan = await tx.plan.findFirst({
      where: { id: request.planId, libraryId: actor.libraryId },
      include: { shift: true },
    });
    if (!plan || plan.branchId !== student.branchId)
      throw new BadRequestException("Pick a plan of the student's branch");
    if (!plan.isActive)
      throw new BadRequestException(`The plan "${plan.name}" is switched off`);
    if (!plan.shift.isActive)
      throw new BadRequestException(
        `The ${plan.shift.name} shift is switched off`,
      );
    const seat = await this.seatOfBranch(
      tx,
      actor,
      request.seatId,
      plan.branchId,
    );

    const endDate = planEndDate(
      request.startDate,
      plan.durationUnit,
      plan.durationCount,
    );
    const booking = await this.insert(tx, actor, {
      studentId: student.id,
      branchId: plan.branchId,
      seatId: seat.id,
      shiftId: plan.shiftId,
      planId: plan.id,
      startDate: request.startDate,
      endDate,
      startMinute: plan.shift.startMinute,
      endMinute: plan.shift.endMinute,
    });
    // Every new plan period is billed; seat changes and swaps (continuations) are not.
    await this.fees.invoiceNewBooking(
      tx,
      actor,
      {
        id: booking.id,
        studentId: student.id,
        studentName: student.name,
        branchId: plan.branchId,
        startDate: request.startDate,
        endDate,
      },
      plan,
      seat,
    );
    return booking;
  }

  /**
   * Moves a running booking to another seat from `fromDate` (default today; never before it starts).
   * From its first day the booking simply moves; later, it is split: the old part ENDS the day before
   * and a continuation (same plan and shift, no new fee) runs on the new seat to the original end.
   */
  async changeSeat(
    actor: AuthUser,
    id: string,
    seatId: string,
    fromDate?: string,
  ): Promise<Booking> {
    const booking = await this.findBooking(actor, id);
    this.assertRunning(booking);
    if (booking.seatId === seatId)
      throw new BadRequestException('The student is already on this seat');
    const from = this.moveDate(booking, fromDate);
    const moved = await this.transaction(async (tx) => {
      await this.seatOfBranch(tx, actor, seatId, booking.branchId);
      return this.moveFrom(
        tx,
        actor,
        booking,
        seatId,
        from,
        'SEAT_CHANGE',
        true,
      );
    });
    return toBooking(moved);
  }

  /** Two students exchange seats from `fromDate` (default today); both bookings must run that day. */
  async swap(
    actor: AuthUser,
    id: string,
    otherId: string,
    fromDate?: string,
  ): Promise<Booking[]> {
    if (id === otherId)
      throw new BadRequestException('Pick another booking to swap with');
    const a = await this.findBooking(actor, id);
    const b = await this.findBooking(actor, otherId);
    this.assertRunning(a);
    this.assertRunning(b);
    if (a.branchId !== b.branchId)
      throw new BadRequestException(
        'Seats can only be swapped within a branch',
      );
    if (a.seatId === b.seatId)
      throw new BadRequestException('Both bookings are on the same seat');

    const from = [
      fromDate ?? todayInIndia(),
      fromDbDate(a.startDate),
      fromDbDate(b.startDate),
    ]
      .sort()
      .at(-1)!;
    if (from > fromDbDate(a.endDate) || from > fromDbDate(b.endDate)) {
      throw new BadRequestException(
        'Both bookings must still run on the swap date',
      );
    }

    const [movedA, movedB] = await this.transaction(async (tx) => {
      // Each seat is briefly held twice inside this transaction; the database checks at commit.
      await tx.$executeRaw`SET CONSTRAINTS "bookings_no_seat_clash", "bookings_no_student_clash" DEFERRED`;
      const newA = await this.moveFrom(
        tx,
        actor,
        a,
        b.seatId,
        from,
        'SWAP',
        false,
      );
      const newB = await this.moveFrom(
        tx,
        actor,
        b,
        a.seatId,
        from,
        'SWAP',
        false,
      );
      await this.assertFree(tx, { ...this.fields(newA), ignore: [newA.id] });
      await this.assertFree(tx, { ...this.fields(newB), ignore: [newB.id] });
      return [newA, newB];
    });
    return [toBooking(movedA), toBooking(movedB)];
  }

  /** Stops a booking early: its seat is free from the day after `endDate`. */
  async end(actor: AuthUser, id: string, endDate: string): Promise<Booking> {
    const booking = await this.findBooking(actor, id);
    this.assertRunning(booking);
    if (endDate < fromDbDate(booking.startDate)) {
      throw new BadRequestException(
        'That is before the booking starts; cancel it instead',
      );
    }
    if (endDate >= fromDbDate(booking.endDate))
      throw new BadRequestException('The booking already ends by then');
    const updated = await this.prisma.booking.update({
      where: { id },
      data: {
        endDate: toDbDate(endDate),
        status: 'ENDED',
        endedReason: 'ENDED_EARLY',
      },
      include: BOOKING_INCLUDE,
    });
    return toBooking(updated);
  }

  /** Voids a booking (a mistake): it no longer holds its seat on any day. */
  async cancel(actor: AuthUser, id: string): Promise<Booking> {
    const booking = await this.findBooking(actor, id);
    if (booking.status === 'CANCELLED')
      throw new ConflictException('This booking is already cancelled');
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.booking.update({
        where: { id },
        data: { status: 'CANCELLED', endedReason: 'CANCELLED' },
        include: BOOKING_INCLUDE,
      });
      await this.fees.voidUnpaidForBookings(
        tx,
        actor,
        [id],
        'Booking cancelled',
      );
      return row;
    });
    return toBooking(updated);
  }

  /** A student leaves on `today`: later bookings are cancelled, running ones end today. */
  async endForLeaving(
    tx: Tx,
    actor: AuthUser,
    studentId: string,
    today: string,
  ): Promise<void> {
    const later = await tx.booking.findMany({
      where: { studentId, ...COUNTED, startDate: { gt: toDbDate(today) } },
      select: { id: true },
    });
    await tx.booking.updateMany({
      where: { id: { in: later.map((b) => b.id) } },
      data: { status: 'CANCELLED', endedReason: 'LEFT' },
    });
    await this.fees.voidUnpaidForBookings(
      tx,
      actor,
      later.map((b) => b.id),
      'Student left before this booking started',
    );
    await tx.booking.updateMany({
      where: {
        studentId,
        ...COUNTED,
        startDate: { lte: toDbDate(today) },
        endDate: { gt: toDbDate(today) },
      },
      data: { endDate: toDbDate(today), status: 'ENDED', endedReason: 'LEFT' },
    });
  }

  /**
   * Every seat of the branch for one shift: who sits there on `date`, or, with a plan, over the whole
   * period the plan would cover from `date` (what the admission form needs to offer only free seats).
   */
  async occupancy(
    actor: AuthUser,
    branchId: string,
    query: { shiftId?: string; planId?: string; date?: string },
  ): Promise<Occupancy> {
    await this.access.require(actor, branchId, 'view');
    const day = query.date ?? todayInIndia();
    let shiftId = query.shiftId;
    let lastDay = day;
    if (query.planId) {
      const plan = await this.prisma.plan.findFirst({
        where: { id: query.planId, branchId },
      });
      if (!plan) throw new BadRequestException('Pick a plan of this branch');
      shiftId = plan.shiftId;
      lastDay = planEndDate(day, plan.durationUnit, plan.durationCount);
    }
    const shift = shiftId
      ? await this.prisma.shift.findFirst({ where: { id: shiftId, branchId } })
      : null;
    if (!shift) throw new BadRequestException('Pick a shift of this branch');

    const [floors, bookings] = await Promise.all([
      this.prisma.floor.findMany({
        where: { branchId },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: { seats: { orderBy: [{ row: 'asc' }, { col: 'asc' }] } },
      }),
      this.prisma.booking.findMany({
        where: {
          branchId,
          ...COUNTED,
          startDate: { lte: toDbDate(addDays(lastDay, EXPIRING_DAYS + 1)) },
          endDate: { gte: toDbDate(day) },
        },
        include: BOOKING_INCLUDE,
      }),
    ]);

    const inWindow = bookings.filter(
      (b) => fromDbDate(b.startDate) <= lastDay && shiftsOverlap(shift, b),
    );
    // A booking is "expiring" when it ends within EXPIRING_DAYS of `day` and nothing follows it.
    const renewed = (b: BookingRow) =>
      bookings.some(
        (next) =>
          next.studentId === b.studentId &&
          fromDbDate(next.startDate) === addDays(fromDbDate(b.endDate), 1),
      );

    const counts = {
      total: 0,
      free: 0,
      booked: 0,
      expiring: 0,
      unavailable: 0,
    };
    const result: Occupancy['floors'] = floors.map((floor) => ({
      id: floor.id,
      name: floor.name,
      rows: floor.rows,
      cols: floor.cols,
      seats: floor.seats.map((seat): OccupancySeat => {
        const here = inWindow.filter((b) => b.seatId === seat.id);
        let state: OccupancySeat['state'];
        if (here.length > 0) {
          const expiring = here.some(
            (b) =>
              daysBetween(day, fromDbDate(b.endDate)) <= EXPIRING_DAYS &&
              !renewed(b),
          );
          state = expiring && !query.planId ? 'EXPIRING' : 'BOOKED';
        } else {
          state = seat.status === 'UNDER_REPAIR' ? 'UNAVAILABLE' : 'FREE';
        }
        counts.total++;
        counts[
          state === 'FREE'
            ? 'free'
            : state === 'BOOKED'
              ? 'booked'
              : state === 'EXPIRING'
                ? 'expiring'
                : 'unavailable'
        ]++;
        return {
          ...toSeat(seat),
          state,
          bookings: here.map((b) => ({
            id: b.id,
            studentId: b.studentId,
            studentName: b.student.name,
            admissionNo: b.student.admissionNo,
            shiftName: b.shift.name,
            endDate: fromDbDate(b.endDate),
          })),
        };
      }),
    }));

    return {
      date: day,
      shift: toShift(shift),
      floors: result,
      counts,
    };
  }

  // ----- internals -----

  /**
   * Runs `work` in a transaction; a clash the database caught (a race) becomes a 409. A deadlock
   * between racing bookings is retried: the check before inserting then sees the winner.
   */
  private async transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await retryOnWriteConflict(() => this.prisma.$transaction(work));
    } catch (error) {
      if (isExclusionViolation(error))
        throw new ConflictException(RACE_MESSAGE);
      throw error;
    }
  }

  private async insert(
    tx: Tx,
    actor: AuthUser,
    data: NewBooking,
  ): Promise<BookingRow> {
    await this.assertFree(tx, { ...data, ignore: [] });
    return tx.booking.create({
      data: {
        ...data,
        libraryId: actor.libraryId,
        startDate: toDbDate(data.startDate),
        endDate: toDbDate(data.endDate),
        createdById: actor.id,
      },
      include: BOOKING_INCLUDE,
    });
  }

  /** Moves `booking` to `seatId` from `from`, in place or by splitting it (see changeSeat). */
  private async moveFrom(
    tx: Tx,
    actor: AuthUser,
    booking: BookingRow,
    seatId: string,
    from: string,
    reason: BookingEndReason,
    check: boolean,
  ): Promise<BookingRow> {
    const fields = this.fields(booking);
    if (from === fields.startDate) {
      if (check)
        await this.assertFree(tx, { ...fields, seatId, ignore: [booking.id] });
      return tx.booking.update({
        where: { id: booking.id },
        data: { seatId },
        include: BOOKING_INCLUDE,
      });
    }
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        endDate: toDbDate(addDays(from, -1)),
        status: 'ENDED',
        endedReason: reason,
      },
    });
    const continuation = {
      ...fields,
      seatId,
      startDate: from,
      previousBookingId: booking.id,
    };
    if (check)
      await this.assertFree(tx, { ...continuation, ignore: [booking.id] });
    return tx.booking.create({
      data: {
        ...continuation,
        libraryId: actor.libraryId,
        startDate: toDbDate(continuation.startDate),
        endDate: toDbDate(continuation.endDate),
        createdById: actor.id,
      },
      include: BOOKING_INCLUDE,
    });
  }

  /** Refuses a booking that would share a day and a minute with another one on the seat or of the student. */
  private async assertFree(
    tx: Tx,
    booking: NewBooking & { ignore: string[] },
  ): Promise<void> {
    const others = await tx.booking.findMany({
      where: {
        ...COUNTED,
        id: { notIn: booking.ignore },
        startDate: { lte: toDbDate(booking.endDate) },
        endDate: { gte: toDbDate(booking.startDate) },
        OR: [{ seatId: booking.seatId }, { studentId: booking.studentId }],
      },
      include: BOOKING_INCLUDE,
    });
    const clash = others.find((other) => shiftsOverlap(booking, other));
    if (!clash) return;
    const until = formatDate(fromDbDate(clash.endDate));
    if (clash.seatId === booking.seatId) {
      throw new ConflictException(
        `Seat ${clash.seat.label} is taken in the ${clash.shift.name} shift by ${clash.student.name} (#${clash.student.admissionNo}) until ${until}`,
      );
    }
    throw new ConflictException(
      `${clash.student.name} already has seat ${clash.seat.label} in the ${clash.shift.name} shift until ${until}`,
    );
  }

  private async seatOfBranch(
    tx: Tx,
    actor: AuthUser,
    seatId: string,
    branchId: string,
  ): Promise<Seat> {
    const seat = await tx.seat.findFirst({
      where: { id: seatId, libraryId: actor.libraryId },
    });
    if (!seat || seat.branchId !== branchId)
      throw new BadRequestException('Pick a seat of this branch');
    if (seat.status !== 'ACTIVE')
      throw new ConflictException(`Seat ${seat.label} is under repair`);
    return seat;
  }

  private async findBooking(actor: AuthUser, id: string): Promise<BookingRow> {
    const booking = await this.prisma.booking.findFirst({
      where: { id, libraryId: actor.libraryId },
      include: BOOKING_INCLUDE,
    });
    if (!booking) throw new NotFoundException('Booking not found');
    await this.access.require(actor, booking.branchId, 'view');
    return booking;
  }

  private assertRunning(booking: BookingRow): void {
    if (booking.status !== 'ACTIVE')
      throw new ConflictException(
        'This booking has already ended or was cancelled',
      );
  }

  /** The date a move takes effect: the asked date (default today), but not before the booking starts. */
  private moveDate(booking: BookingRow, fromDate?: string): string {
    const start = fromDbDate(booking.startDate);
    const from = [fromDate ?? todayInIndia(), start].sort().at(-1)!;
    if (from > fromDbDate(booking.endDate))
      throw new BadRequestException('The booking ends before that date');
    return from;
  }

  private fields(booking: BookingRow): NewBooking {
    return {
      studentId: booking.studentId,
      branchId: booking.branchId,
      seatId: booking.seatId,
      shiftId: booking.shiftId,
      planId: booking.planId,
      startDate: fromDbDate(booking.startDate),
      endDate: fromDbDate(booking.endDate),
      startMinute: booking.startMinute,
      endMinute: booking.endMinute,
    };
  }
}
