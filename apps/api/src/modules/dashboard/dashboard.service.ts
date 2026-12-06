import { Injectable } from '@nestjs/common';
import {
  EXPIRING_DAYS,
  addDays,
  formatTime,
  shiftsOverlap,
  todayInIndia,
  type AuthUser,
  type Dashboard,
  type PaymentMode,
} from '@libms/shared';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { COUNTED } from '../bookings/booking-mapper.js';
import { BranchAccess } from '../branches/branch-access.service.js';

/** How many plans ending soon the dashboard lists (the count covers all). */
const EXPIRING_LIST = 10;

/**
 * The owner's day at a glance: money in, money due, how full each shift is, plans ending, who is
 * inside. Owner: every branch; manager and staff: their branches. Staff see today's money only.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
  ) {}

  async get(actor: AuthUser, branchId?: string): Promise<Dashboard> {
    if (branchId) await this.access.require(actor, branchId, 'view');
    const branches = await this.prisma.branch.findMany({
      where: {
        ...this.access.visibleWhere(actor),
        ...(branchId ? { id: branchId } : {}),
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true },
    });
    const ids = branches.map((b) => b.id);
    const today = todayInIndia();
    const monthStart = `${today.slice(0, 7)}-01`;
    const inBranches = { branchId: { in: ids } };
    const unpaid = {
      ...inBranches,
      status: 'OPEN',
      paidPaise: { lt: this.prisma.invoice.fields.totalPaise },
    } as const satisfies Prisma.InvoiceWhereInput;
    const covering = {
      ...inBranches,
      ...COUNTED,
      startDate: { lte: toDbDate(today) },
      endDate: { gte: toDbDate(today) },
    } as const satisfies Prisma.BookingWhereInput;
    const staff = actor.role === 'STAFF';

    const [
      todayByMode,
      monthByMode,
      dues,
      overdue,
      defaulters,
      shifts,
      seats,
      bookings,
      ending,
      insideNow,
      admissions,
      left,
    ] = await Promise.all([
      this.collection(ids, today, today),
      staff ? null : this.collection(ids, monthStart, today),
      this.prisma.invoice.aggregate({
        where: unpaid,
        _sum: { totalPaise: true, paidPaise: true },
      }),
      this.prisma.invoice.aggregate({
        where: { ...unpaid, dueDate: { lt: toDbDate(today) } },
        _sum: { totalPaise: true, paidPaise: true },
      }),
      this.prisma.invoice.groupBy({
        by: ['studentId'],
        where: { ...unpaid, dueDate: { lt: toDbDate(today) } },
      }),
      this.prisma.shift.findMany({
        where: { ...inBranches, isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { startMinute: 'asc' }],
      }),
      this.prisma.seat.groupBy({
        by: ['branchId'],
        where: { ...inBranches, status: { not: 'UNDER_REPAIR' } },
        _count: true,
      }),
      this.prisma.booking.findMany({
        where: covering,
        select: {
          branchId: true,
          seatId: true,
          studentId: true,
          startMinute: true,
          endMinute: true,
        },
      }),
      this.prisma.booking.findMany({
        where: {
          ...inBranches,
          ...COUNTED,
          endDate: {
            gte: toDbDate(today),
            lte: toDbDate(addDays(today, EXPIRING_DAYS)),
          },
          student: { status: 'ACTIVE' },
        },
        orderBy: { endDate: 'asc' },
        include: {
          student: { select: { name: true, admissionNo: true, phone: true } },
          seat: { select: { label: true } },
          shift: { select: { name: true } },
        },
      }),
      this.prisma.attendance.count({
        where: { ...inBranches, checkOutAt: null, date: toDbDate(today) },
      }),
      this.prisma.student.count({
        where: { ...inBranches, joinedOn: { gte: toDbDate(monthStart) } },
      }),
      this.prisma.booking.findMany({
        where: {
          ...inBranches,
          endedReason: 'LEFT',
          endDate: { gte: toDbDate(addDays(monthStart, -1)) },
        },
        distinct: ['studentId'],
        select: { studentId: true },
      }),
    ]);

    // Plans ending soon: not followed by another booking of the same student.
    const later = ending.length
      ? await this.prisma.booking.findMany({
          where: {
            ...COUNTED,
            studentId: { in: ending.map((b) => b.studentId) },
            startDate: { gt: toDbDate(today) },
          },
          select: { studentId: true, startDate: true },
        })
      : [];
    const notRenewed = ending.filter(
      (b) =>
        !later.some(
          (next) =>
            next.studentId === b.studentId && next.startDate > b.endDate,
        ),
    );

    const seatCount = new Map(seats.map((s) => [s.branchId, s._count]));
    const sum = (row: {
      _sum: { totalPaise: number | null; paidPaise: number | null };
    }) => (row._sum.totalPaise ?? 0) - (row._sum.paidPaise ?? 0);

    return {
      today,
      branchId: branchId ?? null,
      collection: {
        todayPaise: todayByMode.total,
        todayCount: todayByMode.count,
        todayByMode: todayByMode.byMode,
        monthPaise: monthByMode?.total ?? null,
        monthByMode: monthByMode?.byMode ?? null,
      },
      dues: {
        totalPaise: sum(dues),
        overduePaise: sum(overdue),
        defaulters: defaulters.length,
      },
      occupancy: branches.map((branch) => {
        const total = seatCount.get(branch.id) ?? 0;
        const here = bookings.filter((b) => b.branchId === branch.id);
        return {
          branchId: branch.id,
          branchName: branch.name,
          shifts: shifts
            .filter((s) => s.branchId === branch.id)
            .map((shift) => {
              const booked = new Set(
                here
                  .filter((b) => shiftsOverlap(shift, b))
                  .map((b) => b.seatId),
              ).size;
              return {
                shiftId: shift.id,
                name: shift.name,
                startTime: formatTime(shift.startMinute),
                endTime: formatTime(shift.endMinute),
                seats: total,
                booked,
                free: Math.max(0, total - booked),
                percent: total ? Math.round((booked / total) * 100) : 0,
              };
            }),
        };
      }),
      expiring: {
        count: notRenewed.length,
        items: notRenewed.slice(0, EXPIRING_LIST).map((b) => ({
          bookingId: b.id,
          studentId: b.studentId,
          studentName: b.student.name,
          admissionNo: b.student.admissionNo,
          phone: b.student.phone,
          seatLabel: b.seat.label,
          shiftName: b.shift.name,
          endDate: fromDbDate(b.endDate),
        })),
      },
      insideNow,
      students: {
        active: new Set(bookings.map((b) => b.studentId)).size,
        admissionsThisMonth: admissions,
        leftThisMonth: left.length,
      },
    };
  }

  /** Payments (not voided) paid between two dates, both included, by mode. */
  private async collection(branchIds: string[], from: string, to: string) {
    const rows = await this.prisma.payment.groupBy({
      by: ['mode'],
      where: {
        branchId: { in: branchIds },
        voidedAt: null,
        paidOn: { gte: toDbDate(from), lte: toDbDate(to) },
      },
      _sum: { amountPaise: true },
      _count: true,
    });
    const byMode: Partial<Record<PaymentMode, number>> = {};
    let total = 0;
    let count = 0;
    for (const row of rows) {
      const amount = row._sum.amountPaise ?? 0;
      byMode[row.mode] = amount;
      total += amount;
      count += row._count;
    }
    return { total, count, byMode };
  }
}
