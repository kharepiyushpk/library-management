import { Injectable } from '@nestjs/common';
import {
  MAX_REPORT_ROWS,
  PAYMENT_MODES,
  PAYMENT_MODE_LABEL,
  REPORT_LABEL,
  addDays,
  daysBetween,
  formatInvoiceNo,
  formatReceiptNo,
  formatTime,
  shiftsOverlap,
  todayInIndia,
  type AuthUser,
  type Report,
  type ReportCell,
  type ReportColumn,
  type ReportKind,
} from '@libms/shared';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { indiaMinuteOf, lateBy } from '../attendance/attendance.service.js';
import { COUNTED } from '../bookings/booking-mapper.js';
import { BranchAccess } from '../branches/branch-access.service.js';

interface Scope {
  branchIds: string[];
  branchName: string;
  libraryName: string;
  from: string;
  to: string;
}

type Body = Pick<
  Report,
  'summary' | 'columns' | 'rows' | 'totals' | 'truncated'
>;

const col = (
  key: string,
  label: string,
  type: ReportColumn['type'] = 'text',
): ReportColumn => ({
  key,
  label,
  type,
});

/** Sums of the money and number columns marked as adding up. */
function totalsOf(
  rows: Record<string, ReportCell>[],
  keys: string[],
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const key of keys)
    totals[key] = rows.reduce(
      (sum, row) => sum + (typeof row[key] === 'number' ? row[key] : 0),
      0,
    );
  return totals;
}

/**
 * Reports for the owner and managers: collection, dues, seat occupancy and attendance, each as one
 * table with a summary, for the branches the caller can see. The same data is exported to Excel.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
  ) {}

  async build(
    actor: AuthUser,
    kind: ReportKind,
    query: { branchId?: string; from?: string; to?: string },
  ): Promise<Report> {
    const scope = await this.scope(actor, kind, query);
    const body =
      kind === 'collection'
        ? await this.collection(scope)
        : kind === 'dues'
          ? await this.dues(scope)
          : kind === 'occupancy'
            ? await this.occupancy(scope)
            : await this.attendance(scope);
    return {
      kind,
      title: `${REPORT_LABEL[kind]} report`,
      libraryName: scope.libraryName,
      branchName: scope.branchName,
      from: scope.from,
      to: scope.to,
      generatedAt: new Date().toISOString(),
      ...body,
    };
  }

  /** Which branches and dates the report covers. One-day reports use `to` (default today). */
  private async scope(
    actor: AuthUser,
    kind: ReportKind,
    query: { branchId?: string; from?: string; to?: string },
  ): Promise<Scope> {
    if (query.branchId)
      await this.access.require(actor, query.branchId, 'view');
    const [branches, library] = await Promise.all([
      this.prisma.branch.findMany({
        where: {
          ...this.access.visibleWhere(actor),
          ...(query.branchId ? { id: query.branchId } : {}),
        },
        select: { id: true, name: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.library.findUniqueOrThrow({
        where: { id: actor.libraryId },
        select: { name: true },
      }),
    ]);
    const today = todayInIndia();
    const to = query.to ?? today;
    const from =
      kind === 'collection' || kind === 'attendance'
        ? (query.from ?? (query.to ? to : `${today.slice(0, 7)}-01`))
        : to;
    return {
      branchIds: branches.map((b) => b.id),
      branchName: query.branchId ? (branches[0]?.name ?? '') : 'All branches',
      libraryName: library.name,
      from: from > to ? to : from,
      to,
    };
  }

  private async collection(scope: Scope): Promise<Body> {
    const where: Prisma.PaymentWhereInput = {
      branchId: { in: scope.branchIds },
      voidedAt: null,
      paidOn: { gte: toDbDate(scope.from), lte: toDbDate(scope.to) },
    };
    const [byMode, rows] = await Promise.all([
      this.prisma.payment.groupBy({
        by: ['mode'],
        where,
        _sum: { amountPaise: true },
        _count: true,
      }),
      this.prisma.payment.findMany({
        where,
        orderBy: [{ paidOn: 'asc' }, { receiptNo: 'asc' }],
        take: MAX_REPORT_ROWS + 1,
        include: {
          student: { select: { name: true, admissionNo: true } },
          invoice: { select: { invoiceNo: true } },
          receivedBy: { select: { name: true } },
          branch: { select: { name: true } },
        },
      }),
    ]);
    const amount = (mode: string) =>
      byMode.find((m) => m.mode === mode)?._sum.amountPaise ?? 0;
    const total = byMode.reduce((sum, m) => sum + (m._sum.amountPaise ?? 0), 0);
    const count = byMode.reduce((sum, m) => sum + m._count, 0);
    const table = rows.slice(0, MAX_REPORT_ROWS).map((p) => ({
      date: fromDbDate(p.paidOn),
      receipt: formatReceiptNo(p.receiptNo),
      student: p.student.name,
      admissionNo: p.student.admissionNo,
      invoice: formatInvoiceNo(p.invoice.invoiceNo),
      mode: PAYMENT_MODE_LABEL[p.mode],
      reference: p.reference,
      amount: p.amountPaise,
      receivedBy: p.receivedBy?.name ?? null,
      branch: p.branch.name,
    }));
    return {
      summary: [
        { label: 'Collected', value: total, type: 'money' },
        { label: 'Payments', value: count, type: 'number' },
        ...PAYMENT_MODES.filter((m) => amount(m) > 0).map((m) => ({
          label: PAYMENT_MODE_LABEL[m],
          value: amount(m),
          type: 'money' as const,
        })),
      ],
      columns: [
        col('date', 'Date', 'date'),
        col('receipt', 'Receipt'),
        col('student', 'Student'),
        col('admissionNo', 'Adm. no', 'number'),
        col('invoice', 'Invoice'),
        col('mode', 'Mode'),
        col('reference', 'Reference'),
        col('amount', 'Amount', 'money'),
        col('receivedBy', 'Received by'),
        col('branch', 'Branch'),
      ],
      rows: table,
      totals: { amount: total },
      truncated: rows.length > MAX_REPORT_ROWS,
    };
  }

  private async dues(scope: Scope): Promise<Body> {
    const today = scope.to;
    const invoices = await this.prisma.invoice.findMany({
      where: {
        branchId: { in: scope.branchIds },
        status: 'OPEN',
        paidPaise: { lt: this.prisma.invoice.fields.totalPaise },
      },
      orderBy: [{ dueDate: 'asc' }, { invoiceNo: 'asc' }],
      include: {
        student: { select: { name: true, admissionNo: true, phone: true } },
        branch: { select: { name: true } },
      },
    });
    const all = invoices.map((i) => {
      const dueDate = fromDbDate(i.dueDate);
      return {
        student: i.student.name,
        admissionNo: i.student.admissionNo,
        phone: i.student.phone,
        invoice: formatInvoiceNo(i.invoiceNo),
        dueDate,
        daysLate: dueDate < today ? daysBetween(dueDate, today) : 0,
        total: i.totalPaise,
        paid: i.paidPaise,
        due: i.totalPaise - i.paidPaise,
        branch: i.branch.name,
      };
    });
    const overdue = all.filter((r) => r.daysLate > 0);
    const rows = all.slice(0, MAX_REPORT_ROWS);
    return {
      summary: [
        {
          label: 'Total due',
          value: all.reduce((s, r) => s + r.due, 0),
          type: 'money',
        },
        {
          label: 'Overdue',
          value: overdue.reduce((s, r) => s + r.due, 0),
          type: 'money',
        },
        { label: 'Invoices', value: all.length, type: 'number' },
        {
          label: 'Students owing',
          value: new Set(invoices.map((i) => i.studentId)).size,
          type: 'number',
        },
      ],
      columns: [
        col('student', 'Student'),
        col('admissionNo', 'Adm. no', 'number'),
        col('phone', 'Mobile'),
        col('invoice', 'Invoice'),
        col('dueDate', 'Due date', 'date'),
        col('daysLate', 'Days late', 'number'),
        col('total', 'Total', 'money'),
        col('paid', 'Paid', 'money'),
        col('due', 'Due', 'money'),
        col('branch', 'Branch'),
      ],
      rows,
      totals: totalsOf(all, ['total', 'paid', 'due']),
      truncated: all.length > MAX_REPORT_ROWS,
    };
  }

  /** Each shift on the day: seats (not under repair), seats booked, free, percent. */
  private async occupancy(scope: Scope): Promise<Body> {
    const day = toDbDate(scope.to);
    const [branches, shifts, seats, bookings] = await Promise.all([
      this.prisma.branch.findMany({
        where: { id: { in: scope.branchIds } },
        select: { id: true, name: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.shift.findMany({
        where: { branchId: { in: scope.branchIds }, isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { startMinute: 'asc' }],
      }),
      this.prisma.seat.groupBy({
        by: ['branchId'],
        where: {
          branchId: { in: scope.branchIds },
          status: { not: 'UNDER_REPAIR' },
        },
        _count: true,
      }),
      this.prisma.booking.findMany({
        where: {
          branchId: { in: scope.branchIds },
          ...COUNTED,
          startDate: { lte: day },
          endDate: { gte: day },
        },
        select: {
          branchId: true,
          seatId: true,
          startMinute: true,
          endMinute: true,
        },
      }),
    ]);
    const seatCount = new Map(seats.map((s) => [s.branchId, s._count]));
    const rows = branches.flatMap((branch) => {
      const total = seatCount.get(branch.id) ?? 0;
      const here = bookings.filter((b) => b.branchId === branch.id);
      return shifts
        .filter((s) => s.branchId === branch.id)
        .map((shift) => {
          const booked = new Set(
            here.filter((b) => shiftsOverlap(shift, b)).map((b) => b.seatId),
          ).size;
          return {
            branch: branch.name,
            shift: shift.name,
            time: `${formatTime(shift.startMinute)}–${formatTime(shift.endMinute)}`,
            seats: total,
            booked,
            free: Math.max(0, total - booked),
            percent: total ? Math.round((booked / total) * 100) : 0,
          };
        });
    });
    const seatTotal = branches.reduce(
      (s, b) => s + (seatCount.get(b.id) ?? 0),
      0,
    );
    const bookedSeats = new Set(bookings.map((b) => b.seatId)).size;
    return {
      summary: [
        { label: 'Seats', value: seatTotal, type: 'number' },
        { label: 'Seats with a booking', value: bookedSeats, type: 'number' },
        {
          label: 'Fullest shift',
          value: rows.length ? Math.max(...rows.map((r) => r.percent)) : 0,
          type: 'percent',
        },
      ],
      columns: [
        col('branch', 'Branch'),
        col('shift', 'Shift'),
        col('time', 'Time'),
        col('seats', 'Seats', 'number'),
        col('booked', 'Booked', 'number'),
        col('free', 'Free', 'number'),
        col('percent', 'Booked %', 'percent'),
      ],
      rows,
      totals: {},
      truncated: false,
    };
  }

  /**
   * Per student with a seat or a visit in the period: days the seat was booked (up to today), days
   * present, attendance %, late days, hours inside (closed visits) and the last visit.
   */
  private async attendance(scope: Scope): Promise<Body> {
    const from = toDbDate(scope.from);
    const last = scope.to < todayInIndia() ? scope.to : todayInIndia();
    const to = toDbDate(scope.to);
    const [visits, bookings] = await Promise.all([
      this.prisma.attendance.findMany({
        where: {
          branchId: { in: scope.branchIds },
          date: { gte: from, lte: to },
        },
        select: {
          studentId: true,
          date: true,
          checkInAt: true,
          checkOutAt: true,
        },
      }),
      this.prisma.booking.findMany({
        where: {
          branchId: { in: scope.branchIds },
          ...COUNTED,
          startDate: { lte: to },
          endDate: { gte: from },
        },
        select: {
          studentId: true,
          startDate: true,
          endDate: true,
          startMinute: true,
          endMinute: true,
          seat: { select: { label: true } },
          shift: { select: { name: true } },
        },
        orderBy: { startDate: 'asc' },
      }),
    ]);
    const ids = [
      ...new Set([
        ...visits.map((v) => v.studentId),
        ...bookings.map((b) => b.studentId),
      ]),
    ];
    const students = await this.prisma.student.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        name: true,
        admissionNo: true,
        phone: true,
        branch: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
    });

    const all = students.map((student) => {
      const mine = bookings.filter((b) => b.studentId === student.id);
      const booked = new Set<string>();
      for (const b of mine) {
        const start =
          fromDbDate(b.startDate) > scope.from
            ? fromDbDate(b.startDate)
            : scope.from;
        const end = fromDbDate(b.endDate) < last ? fromDbDate(b.endDate) : last;
        for (let d = start; d <= end; d = addDays(d, 1)) booked.add(d);
      }
      const seen = visits.filter((v) => v.studentId === student.id);
      const days = new Set<string>();
      const lateDays = new Set<string>();
      let minutes = 0;
      for (const v of seen) {
        const date = fromDbDate(v.date);
        days.add(date);
        const booking = mine.find(
          (b) => b.startDate <= v.date && b.endDate >= v.date,
        );
        if (booking && lateBy(indiaMinuteOf(v.checkInAt), booking) > 0)
          lateDays.add(date);
        if (v.checkOutAt)
          minutes += Math.max(
            0,
            (v.checkOutAt.getTime() - v.checkInAt.getTime()) / 60_000,
          );
      }
      const current = mine.at(-1);
      const lastVisit = [...days].sort().at(-1) ?? null;
      return {
        student: student.name,
        admissionNo: student.admissionNo,
        phone: student.phone,
        seat: current ? `${current.seat.label} · ${current.shift.name}` : null,
        bookedDays: booked.size,
        present: days.size,
        percent: booked.size
          ? Math.min(100, Math.round((days.size / booked.size) * 100))
          : null,
        late: lateDays.size,
        hours: Math.round(minutes / 6) / 10,
        lastVisit,
        branch: student.branch.name,
      };
    });
    const visitDays = new Set(visits.map((v) => fromDbDate(v.date))).size;
    return {
      summary: [
        { label: 'Visits', value: visits.length, type: 'number' },
        {
          label: 'Students who came',
          value: all.filter((r) => r.present > 0).length,
          type: 'number',
        },
        {
          label: 'Average a day',
          value: visitDays
            ? Math.round((visits.length / visitDays) * 10) / 10
            : 0,
          type: 'number',
        },
        {
          label: 'Never came',
          value: all.filter((r) => r.present === 0).length,
          type: 'number',
        },
      ],
      columns: [
        col('student', 'Student'),
        col('admissionNo', 'Adm. no', 'number'),
        col('phone', 'Mobile'),
        col('seat', 'Seat'),
        col('bookedDays', 'Days booked', 'number'),
        col('present', 'Days present', 'number'),
        col('percent', 'Attendance %', 'percent'),
        col('late', 'Late days', 'number'),
        col('hours', 'Hours', 'number'),
        col('lastVisit', 'Last visit', 'date'),
        col('branch', 'Branch'),
      ],
      rows: all.slice(0, MAX_REPORT_ROWS),
      totals: totalsOf(all, ['present', 'late', 'hours']),
      truncated: all.length > MAX_REPORT_ROWS,
    };
  }
}
