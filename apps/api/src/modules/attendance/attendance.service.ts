import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LATE_AFTER_MINUTES,
  addDays,
  formatTime,
  todayInIndia,
  type AbsentStudent,
  type AttendanceDay,
  type AuthUser,
  type CheckInResult,
  type StudentAttendance,
  type Visit,
} from '@libms/shared';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import { isExclusionViolation } from '../../common/utils/prisma-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Attendance, Prisma } from '../../generated/prisma/client.js';
import { COUNTED } from '../bookings/booking-mapper.js';
import { BranchAccess } from '../branches/branch-access.service.js';
import { FeesService } from '../fees/fees.service.js';

const VISIT_INCLUDE = {
  student: {
    select: { name: true, admissionNo: true, phone: true },
  },
} as const satisfies Prisma.AttendanceInclude;
type VisitRow = Attendance & {
  student: { name: string; admissionNo: number; phone: string };
};

/** The booking a visit is checked against (seat and shift times on that day). */
interface DayBooking {
  studentId: string;
  startMinute: number;
  endMinute: number;
  seat: { label: string };
  shift: { name: string };
}

const BOOKING_SELECT = {
  studentId: true,
  startMinute: true,
  endMinute: true,
  seat: { select: { label: true } },
  shift: { select: { name: true } },
} as const satisfies Prisma.BookingSelect;

/** Minutes from midnight, India time, of a moment. */
export function indiaMinuteOf(moment: Date): number {
  return (moment.getUTCHours() * 60 + moment.getUTCMinutes() + 330) % (24 * 60);
}

/**
 * How late a check-in is: minutes after the shift's start, once past the grace period; 0 when on
 * time, before the shift, or for shifts that run past midnight.
 */
export function lateBy(
  checkInMinute: number,
  shift: { startMinute: number; endMinute: number },
): number {
  if (shift.endMinute <= shift.startMinute) return 0;
  const late = checkInMinute - shift.startMinute;
  return late > LATE_AFTER_MINUTES && checkInMinute < shift.endMinute
    ? late
    : 0;
}

/**
 * Manual check-in and check-out at the desk. A student with a seat booked for today checks in once;
 * the database allows only one open visit per student. Visits nobody closed are closed at night.
 */
@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
    private readonly fees: FeesService,
  ) {}

  async checkIn(actor: AuthUser, studentId: string): Promise<CheckInResult> {
    const student = await this.findStudent(actor, studentId);
    if (student.status !== 'ACTIVE') {
      throw new ConflictException(
        `${student.name} is marked as ${student.status === 'LEFT' ? 'left' : 'blocked'}`,
      );
    }
    const today = todayInIndia();
    const booking = await this.prisma.booking.findFirst({
      where: {
        studentId,
        ...COUNTED,
        startDate: { lte: toDbDate(today) },
        endDate: { gte: toDbDate(today) },
      },
      select: { ...BOOKING_SELECT, branchId: true },
    });
    if (!booking) {
      throw new ConflictException(
        `${student.name} has no seat booked for today. Renew the plan first.`,
      );
    }
    const open = await this.prisma.attendance.findFirst({
      where: { studentId, checkOutAt: null },
    });
    if (open)
      throw new ConflictException(this.alreadyInside(student.name, open));

    let visit: VisitRow;
    try {
      visit = await this.prisma.attendance.create({
        data: {
          libraryId: actor.libraryId,
          branchId: booking.branchId,
          studentId,
          date: toDbDate(today),
          checkInAt: new Date(),
          checkedInById: actor.id,
        },
        include: VISIT_INCLUDE,
      });
    } catch (error) {
      // Two check-ins at the same moment: the database keeps one.
      if (isExclusionViolation(error))
        throw new ConflictException(`${student.name} is already checked in`);
      throw error;
    }
    const [due, overdue] = await Promise.all([
      this.fees.dueByStudent([studentId]),
      this.prisma.invoice.count({
        where: {
          studentId,
          status: 'OPEN',
          paidPaise: { lt: this.prisma.invoice.fields.totalPaise },
          dueDate: { lt: toDbDate(today) },
        },
      }),
    ]);
    return {
      visit: this.toVisit(visit, booking, actor.name),
      duePaise: due.get(studentId) ?? 0,
      overdue: overdue > 0,
    };
  }

  async checkOut(actor: AuthUser, studentId: string): Promise<Visit> {
    const student = await this.findStudent(actor, studentId);
    const open = await this.prisma.attendance.findFirst({
      where: { studentId, checkOutAt: null },
    });
    if (!open) throw new ConflictException(`${student.name} is not checked in`);
    const now = new Date();
    const visit = await this.prisma.attendance.update({
      where: { id: open.id },
      data: {
        checkOutAt: now < open.checkInAt ? open.checkInAt : now,
        checkedOutById: actor.id,
      },
      include: VISIT_INCLUDE,
    });
    const [withNames] = await this.withBookings([visit]);
    return withNames;
  }

  /** The register of one branch for one day: who came (late or not), who is inside, who is absent. */
  async day(
    actor: AuthUser,
    query: { branchId: string; date?: string },
  ): Promise<AttendanceDay> {
    await this.access.require(actor, query.branchId, 'view');
    const today = todayInIndia();
    const date = query.date ?? today;
    const [visits, bookings] = await Promise.all([
      this.prisma.attendance.findMany({
        where: { branchId: query.branchId, date: toDbDate(date) },
        orderBy: { checkInAt: 'desc' },
        include: VISIT_INCLUDE,
      }),
      this.prisma.booking.findMany({
        where: {
          branchId: query.branchId,
          ...COUNTED,
          startDate: { lte: toDbDate(date) },
          endDate: { gte: toDbDate(date) },
          student: { status: 'ACTIVE' },
        },
        select: {
          ...BOOKING_SELECT,
          student: { select: { name: true, admissionNo: true, phone: true } },
        },
        orderBy: [{ startMinute: 'asc' }, { seat: { label: 'asc' } }],
      }),
    ]);
    const came = new Set(visits.map((v) => v.studentId));
    const absent: AbsentStudent[] = [];
    const counted = new Set<string>();
    for (const b of bookings) {
      if (counted.has(b.studentId)) continue;
      counted.add(b.studentId);
      if (came.has(b.studentId)) continue;
      absent.push({
        studentId: b.studentId,
        studentName: b.student.name,
        admissionNo: b.student.admissionNo,
        phone: b.student.phone,
        seatLabel: b.seat.label,
        shiftName: b.shift.name,
        startTime: formatTime(b.startMinute),
      });
    }
    const byStudent = new Map<string, DayBooking>(
      bookings.map((b) => [b.studentId, b]),
    );
    const names = await this.userNames(visits);
    return {
      date,
      branchId: query.branchId,
      visits: visits.map((v) =>
        this.toVisit(
          v,
          byStudent.get(v.studentId) ?? null,
          names.get(v.checkedInById ?? '') ?? null,
        ),
      ),
      insideCount:
        date === today ? visits.filter((v) => !v.checkOutAt).length : 0,
      absent,
      bookedCount: counted.size,
    };
  }

  /** One student's visits in a month, and whether they are inside now. */
  async forStudent(
    actor: AuthUser,
    studentId: string,
    month = todayInIndia().slice(0, 7),
  ): Promise<StudentAttendance> {
    await this.findStudent(actor, studentId);
    const first = `${month}-01`;
    const nextMonth = addDays(`${month}-28`, 4).slice(0, 7);
    const [visits, open] = await Promise.all([
      this.prisma.attendance.findMany({
        where: {
          studentId,
          date: { gte: toDbDate(first), lt: toDbDate(`${nextMonth}-01`) },
        },
        orderBy: { checkInAt: 'desc' },
        include: VISIT_INCLUDE,
      }),
      this.prisma.attendance.findFirst({
        where: { studentId, checkOutAt: null },
        include: VISIT_INCLUDE,
      }),
    ]);
    const inMonth = open && !visits.some((v) => v.id === open.id);
    const all = await this.withBookings(inMonth ? [...visits, open] : visits);
    return {
      month,
      daysPresent: new Set(visits.map((v) => fromDbDate(v.date))).size,
      visits: all.slice(0, visits.length),
      inside: open ? (all.find((v) => v.id === open.id) ?? null) : null,
    };
  }

  /** Nightly: visits from earlier days still open are closed at 23:59 of their day. */
  async closeOpenVisits(today = todayInIndia()): Promise<number> {
    const open = await this.prisma.attendance.findMany({
      where: { checkOutAt: null, date: { lt: toDbDate(today) } },
      select: { id: true, date: true, checkInAt: true },
    });
    for (const visit of open) {
      const endOfDay = new Date(`${fromDbDate(visit.date)}T23:59:59+05:30`);
      await this.prisma.attendance.update({
        where: { id: visit.id },
        data: {
          checkOutAt: endOfDay < visit.checkInAt ? visit.checkInAt : endOfDay,
          autoClosed: true,
        },
      });
    }
    return open.length;
  }

  // ----- internals -----

  private async findStudent(actor: AuthUser, studentId: string) {
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, libraryId: actor.libraryId },
    });
    if (!student) throw new NotFoundException('Student not found');
    await this.access.require(actor, student.branchId, 'view');
    return student;
  }

  /** Adds each visit's booking (seat, shift) on its day, and who checked it in. */
  private async withBookings(visits: VisitRow[]): Promise<Visit[]> {
    if (visits.length === 0) return [];
    const bookings = await this.prisma.booking.findMany({
      where: {
        studentId: { in: [...new Set(visits.map((v) => v.studentId))] },
        ...COUNTED,
        startDate: {
          lte: visits.reduce(
            (a, v) => (v.date > a ? v.date : a),
            visits[0].date,
          ),
        },
        endDate: {
          gte: visits.reduce(
            (a, v) => (v.date < a ? v.date : a),
            visits[0].date,
          ),
        },
      },
      select: { ...BOOKING_SELECT, startDate: true, endDate: true },
    });
    const names = await this.userNames(visits);
    return visits.map((v) =>
      this.toVisit(
        v,
        bookings.find(
          (b) =>
            b.studentId === v.studentId &&
            b.startDate <= v.date &&
            b.endDate >= v.date,
        ) ?? null,
        names.get(v.checkedInById ?? '') ?? null,
      ),
    );
  }

  private async userNames(visits: Attendance[]): Promise<Map<string, string>> {
    const ids = [
      ...new Set(
        visits.map((v) => v.checkedInById).filter((id) => id !== null),
      ),
    ];
    if (ids.length === 0) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(users.map((u) => [u.id, u.name]));
  }

  private toVisit(
    row: VisitRow,
    booking: DayBooking | null,
    checkedInByName: string | null,
  ): Visit {
    return {
      id: row.id,
      studentId: row.studentId,
      studentName: row.student.name,
      admissionNo: row.student.admissionNo,
      phone: row.student.phone,
      branchId: row.branchId,
      date: fromDbDate(row.date),
      checkInAt: row.checkInAt.toISOString(),
      checkOutAt: row.checkOutAt?.toISOString() ?? null,
      autoClosed: row.autoClosed,
      seatLabel: booking?.seat.label ?? null,
      shiftName: booking?.shift.name ?? null,
      lateByMinutes: booking
        ? lateBy(indiaMinuteOf(row.checkInAt), booking)
        : 0,
      checkedInByName,
    };
  }

  private alreadyInside(name: string, open: Attendance): string {
    const since = new Intl.DateTimeFormat('en-IN', {
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata',
    }).format(open.checkInAt);
    return `${name} is already checked in (since ${since})`;
  }
}
