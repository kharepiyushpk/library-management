import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  addDays,
  daysOverdue,
  dueBucketRange,
  formatDate,
  formatInvoiceNo,
  formatReceiptNo,
  formatRupees,
  todayInIndia,
  type AuthUser,
  type DueBucket,
  type DuePage,
  type FeeSettings,
  type Invoice,
  type Payment,
  type PaymentMode,
  type PaymentPage,
  type Receipt,
  type StudentFees,
} from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import { isCheckViolation } from '../../common/utils/prisma-errors.js';
import type {
  InvoiceLineKind,
  Plan,
  Prisma,
} from '../../generated/prisma/client.js';
import { ActivityService } from '../activity/activity.service.js';
import { BranchAccess } from '../branches/branch-access.service.js';
import {
  INVOICE_INCLUDE,
  PAYMENT_INCLUDE,
  toInvoice,
  toPayment,
  type InvoiceRow,
} from './invoice-mapper.js';

type Tx = Prisma.TransactionClient;

/** Bookings that count (not cancelled). */
const COUNTED = {
  status: { not: 'CANCELLED' },
} as const satisfies Prisma.BookingWhereInput;

export interface NewBookingForInvoice {
  id: string;
  studentId: string;
  studentName: string;
  branchId: string;
  startDate: string;
  endDate: string;
}

export interface PaymentInput {
  amountPaise: number;
  mode: PaymentMode;
  reference?: string;
  note?: string;
  paidOn?: string;
}

/**
 * Invoices, payments, discounts and late fees. Every money action is written to the activity log in
 * the same transaction. Amounts are paise; an invoice keeps its total and paid sums on the row (the
 * database refuses paid > total), so dues can be listed without adding up payments each time.
 */
@Injectable()
export class FeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
    private readonly activity: ActivityService,
  ) {}

  // ---------------------------------------------------------------- invoices from bookings

  /**
   * The invoice for a new booking: the plan's price, the admission fee and security deposit the first
   * time only, and the locker fee when the seat has a locker. Due on the booking's first day. Nothing
   * is raised when all of it comes to ₹0.
   */
  async invoiceNewBooking(
    tx: Tx,
    actor: AuthUser,
    booking: NewBookingForInvoice,
    plan: Plan,
    seat: { hasLocker: boolean },
  ): Promise<string | null> {
    const lines: {
      kind: InvoiceLineKind;
      description: string;
      amountPaise: number;
    }[] = [
      {
        kind: 'PLAN',
        description: `${plan.name} · ${formatDate(booking.startDate)} to ${formatDate(booking.endDate)}`,
        amountPaise: plan.pricePaise,
      },
    ];
    if (
      plan.admissionFeePaise > 0 &&
      !(await this.hasCharged(tx, booking.studentId, 'ADMISSION_FEE'))
    ) {
      lines.push({
        kind: 'ADMISSION_FEE',
        description: 'Admission fee',
        amountPaise: plan.admissionFeePaise,
      });
    }
    if (
      plan.securityDepositPaise > 0 &&
      !(await this.hasCharged(tx, booking.studentId, 'SECURITY_DEPOSIT'))
    ) {
      lines.push({
        kind: 'SECURITY_DEPOSIT',
        description: 'Security deposit (refundable)',
        amountPaise: plan.securityDepositPaise,
      });
    }
    if (seat.hasLocker && plan.lockerFeePaise > 0) {
      lines.push({
        kind: 'LOCKER_FEE',
        description: 'Locker',
        amountPaise: plan.lockerFeePaise,
      });
    }
    const total = lines.reduce((sum, line) => sum + line.amountPaise, 0);
    if (total === 0) return null;

    const invoiceNo = await this.nextNumber(tx, actor.libraryId, 'invoice');
    const invoice = await tx.invoice.create({
      data: {
        libraryId: actor.libraryId,
        branchId: booking.branchId,
        studentId: booking.studentId,
        bookingId: booking.id,
        invoiceNo,
        issueDate: toDbDate(todayInIndia()),
        dueDate: toDbDate(booking.startDate),
        totalPaise: total,
        createdById: actor.id,
        lines: {
          create: lines.map((line) => ({ ...line, createdById: actor.id })),
        },
      },
    });
    await this.activity.record(tx, actor, {
      branchId: booking.branchId,
      action: 'invoice.create',
      entityType: 'invoice',
      entityId: invoice.id,
      summary: `${formatInvoiceNo(invoiceNo)} raised for ${booking.studentName}: ${formatRupees(total)}`,
      data: { lines },
    });
    return invoice.id;
  }

  /** Raises the invoice for a booking made before fees existed (or whose invoice was voided). */
  async createForBooking(actor: AuthUser, bookingId: string): Promise<Invoice> {
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, libraryId: actor.libraryId },
      include: { plan: true, seat: true, student: true, invoice: true },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    await this.access.require(actor, booking.branchId, 'view');
    if (booking.status === 'CANCELLED')
      throw new ConflictException('This booking was cancelled');
    if (booking.previousBookingId) {
      throw new BadRequestException(
        "This booking continues an earlier one after a seat change; its fee is on that booking's invoice",
      );
    }
    if (booking.invoice && booking.invoice.status === 'OPEN') {
      throw new ConflictException(
        `This booking already has ${formatInvoiceNo(booking.invoice.invoiceNo)}`,
      );
    }
    const id = await this.prisma.$transaction(async (tx) => {
      // A voided invoice gives up its booking so a fresh one can be raised.
      if (booking.invoice)
        await tx.invoice.update({
          where: { id: booking.invoice.id },
          data: { bookingId: null },
        });
      return this.invoiceNewBooking(
        tx,
        actor,
        {
          id: booking.id,
          studentId: booking.studentId,
          studentName: booking.student.name,
          branchId: booking.branchId,
          startDate: fromDbDate(booking.startDate),
          endDate: fromDbDate(booking.endDate),
        },
        booking.plan,
        booking.seat,
      );
    });
    if (!id)
      throw new BadRequestException(
        'This plan costs nothing, so there is nothing to bill',
      );
    return this.invoiceDto(id);
  }

  /** Cancelled bookings: their invoices go void, unless money was already taken (then the owner decides). */
  async voidUnpaidForBookings(
    tx: Tx,
    actor: AuthUser,
    bookingIds: string[],
    reason: string,
  ): Promise<void> {
    if (bookingIds.length === 0) return;
    const invoices = await tx.invoice.findMany({
      where: { bookingId: { in: bookingIds }, status: 'OPEN', paidPaise: 0 },
    });
    for (const invoice of invoices) {
      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          status: 'VOID',
          voidReason: reason,
          voidedAt: new Date(),
          voidedById: actor.id,
        },
      });
      await this.activity.record(tx, actor, {
        branchId: invoice.branchId,
        action: 'invoice.void',
        entityType: 'invoice',
        entityId: invoice.id,
        summary: `${formatInvoiceNo(invoice.invoiceNo)} voided: ${reason}`,
      });
    }
  }

  // ---------------------------------------------------------------- reading

  async studentFees(actor: AuthUser, studentId: string): Promise<StudentFees> {
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, libraryId: actor.libraryId },
    });
    if (!student) throw new NotFoundException('Student not found');
    await this.access.require(actor, student.branchId, 'view');
    const today = todayInIndia();
    const [rows, bookings] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { studentId },
        orderBy: [{ invoiceNo: 'desc' }],
        include: INVOICE_INCLUDE,
      }),
      this.prisma.booking.findMany({
        where: { studentId, ...COUNTED },
        select: {
          id: true,
          endDate: true,
          previousBookingId: true,
          invoice: { select: { status: true } },
        },
      }),
    ]);
    const invoices = rows.map((row) => toInvoice(row, today));
    const open = invoices.filter(
      (inv) => inv.status === 'OPEN' && inv.duePaise > 0,
    );
    const lastEnd = bookings
      .map((b) => fromDbDate(b.endDate))
      .sort()
      .at(-1);
    const nextDueDate =
      open.map((inv) => inv.dueDate).sort()[0] ??
      (lastEnd && lastEnd >= today ? addDays(lastEnd, 1) : null);
    return {
      duePaise: open.reduce((sum, inv) => sum + inv.duePaise, 0),
      nextDueDate,
      invoices,
      uninvoicedBookingIds: bookings
        .filter(
          (b) =>
            !b.previousBookingId && (!b.invoice || b.invoice.status === 'VOID'),
        )
        .map((b) => b.id),
    };
  }

  /** Money still due per student (open invoices), for student lists. */
  async dueByStudent(studentIds: string[]): Promise<Map<string, number>> {
    if (studentIds.length === 0) return new Map();
    const sums = await this.prisma.invoice.groupBy({
      by: ['studentId'],
      where: { studentId: { in: studentIds }, status: 'OPEN' },
      _sum: { totalPaise: true, paidPaise: true },
    });
    return new Map(
      sums.map((s) => [
        s.studentId,
        (s._sum.totalPaise ?? 0) - (s._sum.paidPaise ?? 0),
      ]),
    );
  }

  async dues(
    actor: AuthUser,
    query: {
      branchId?: string;
      bucket: DueBucket;
      page: number;
      pageSize: number;
    },
  ): Promise<DuePage> {
    const today = todayInIndia();
    const range = dueBucketRange(query.bucket, today);
    const where: Prisma.InvoiceWhereInput = {
      libraryId: actor.libraryId,
      status: 'OPEN',
      paidPaise: { lt: this.prisma.invoice.fields.totalPaise },
      branch: this.access.visibleWhere(actor),
      ...(query.branchId ? { branchId: query.branchId } : {}),
      dueDate: {
        ...(range.from ? { gte: toDbDate(range.from) } : {}),
        ...(range.to ? { lte: toDbDate(range.to) } : {}),
      },
    };
    const [total, sums, rows] = await Promise.all([
      this.prisma.invoice.count({ where }),
      this.prisma.invoice.aggregate({
        where,
        _sum: { totalPaise: true, paidPaise: true },
      }),
      this.prisma.invoice.findMany({
        where,
        orderBy: [{ dueDate: 'asc' }, { invoiceNo: 'asc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          student: { select: { name: true, admissionNo: true, phone: true } },
          branch: { select: { name: true } },
        },
      }),
    ]);
    return {
      items: rows.map((row) => {
        const dueDate = fromDbDate(row.dueDate);
        return {
          invoiceId: row.id,
          invoiceNo: row.invoiceNo,
          studentId: row.studentId,
          studentName: row.student.name,
          admissionNo: row.student.admissionNo,
          phone: row.student.phone,
          branchName: row.branch.name,
          dueDate,
          daysOverdue: daysOverdue(dueDate, today),
          totalPaise: row.totalPaise,
          paidPaise: row.paidPaise,
          duePaise: row.totalPaise - row.paidPaise,
        };
      }),
      total,
      duePaise: (sums._sum.totalPaise ?? 0) - (sums._sum.paidPaise ?? 0),
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** Money collected between two dates. Staff see today's collection only (roles matrix). */
  async payments(
    actor: AuthUser,
    query: {
      branchId?: string;
      from?: string;
      to?: string;
      page: number;
      pageSize: number;
    },
  ): Promise<PaymentPage> {
    const today = todayInIndia();
    const staff = actor.role === 'STAFF';
    const from = staff ? today : (query.from ?? today);
    const to = staff
      ? today
      : (query.to ?? (query.from && query.from > today ? query.from : today));
    const where: Prisma.PaymentWhereInput = {
      libraryId: actor.libraryId,
      branch: this.access.visibleWhere(actor),
      ...(query.branchId ? { branchId: query.branchId } : {}),
      paidOn: { gte: toDbDate(from), lte: toDbDate(to) },
    };
    const [total, byMode, rows] = await Promise.all([
      this.prisma.payment.count({ where }),
      this.prisma.payment.groupBy({
        by: ['mode'],
        where: { ...where, voidedAt: null },
        _sum: { amountPaise: true },
      }),
      this.prisma.payment.findMany({
        where,
        orderBy: [{ paidOn: 'desc' }, { receiptNo: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: PAYMENT_INCLUDE,
      }),
    ]);
    const modes = Object.fromEntries(
      byMode.map((m) => [m.mode, m._sum.amountPaise ?? 0]),
    );
    return {
      items: rows.map(toPayment),
      total,
      collectedPaise: Object.values(modes).reduce((sum, v) => sum + v, 0),
      byMode: modes,
      from,
      to,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async receipt(actor: AuthUser, paymentId: string): Promise<Receipt> {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, libraryId: actor.libraryId },
      include: {
        ...PAYMENT_INCLUDE,
        student: { select: { name: true, admissionNo: true, phone: true } },
        invoice: { include: { lines: { orderBy: { createdAt: 'asc' } } } },
        branch: { include: { library: { select: { name: true } } } },
      },
    });
    if (!payment) throw new NotFoundException('Receipt not found');
    await this.access.require(actor, payment.branchId, 'view');
    const inv = payment.invoice;
    return {
      payment: toPayment(payment),
      invoice: {
        invoiceNo: inv.invoiceNo,
        issueDate: fromDbDate(inv.issueDate),
        dueDate: fromDbDate(inv.dueDate),
        totalPaise: inv.totalPaise,
        paidPaise: inv.paidPaise,
        duePaise: inv.status === 'VOID' ? 0 : inv.totalPaise - inv.paidPaise,
        lines: inv.lines.map((line) => ({
          id: line.id,
          kind: line.kind,
          description: line.description,
          amountPaise: line.amountPaise,
          createdAt: line.createdAt.toISOString(),
        })),
      },
      student: payment.student,
      branch: {
        name: payment.branch.name,
        address: payment.branch.address,
        city: payment.branch.city,
        phone: payment.branch.phone,
        gstin: payment.branch.gstin,
      },
      libraryName: payment.branch.library.name,
    };
  }

  // ---------------------------------------------------------------- money actions

  async recordPayment(
    actor: AuthUser,
    invoiceId: string,
    input: PaymentInput,
  ): Promise<Payment> {
    const invoice = await this.findInvoice(actor, invoiceId);
    this.assertOpen(invoice);
    const due = invoice.totalPaise - invoice.paidPaise;
    if (due <= 0)
      throw new ConflictException(
        `${formatInvoiceNo(invoice.invoiceNo)} is already paid`,
      );
    if (input.amountPaise > due) {
      throw new BadRequestException(
        `Only ${formatRupees(due)} is due on ${formatInvoiceNo(invoice.invoiceNo)}`,
      );
    }
    const today = todayInIndia();
    const paidOn = input.paidOn ?? today;
    if (paidOn > today)
      throw new BadRequestException('The payment date cannot be in the future');

    const payment = await this.money(async (tx) => {
      const receiptNo = await this.nextNumber(tx, actor.libraryId, 'receipt');
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { paidPaise: { increment: input.amountPaise } },
      });
      const created = await tx.payment.create({
        data: {
          libraryId: actor.libraryId,
          branchId: invoice.branchId,
          studentId: invoice.studentId,
          invoiceId: invoice.id,
          receiptNo,
          amountPaise: input.amountPaise,
          mode: input.mode,
          reference: input.reference,
          note: input.note,
          paidOn: toDbDate(paidOn),
          receivedById: actor.id,
        },
        include: PAYMENT_INCLUDE,
      });
      await this.activity.record(tx, actor, {
        branchId: invoice.branchId,
        action: 'payment.create',
        entityType: 'payment',
        entityId: created.id,
        summary: `${formatReceiptNo(receiptNo)}: ${formatRupees(input.amountPaise)} (${input.mode}) from ${invoice.student.name} against ${formatInvoiceNo(invoice.invoiceNo)}`,
        data: {
          amountPaise: input.amountPaise,
          mode: input.mode,
          reference: input.reference ?? null,
          paidOn,
        },
      });
      return created;
    });
    return toPayment(payment);
  }

  /** A discount (or waiver). Managers are held to the owner's limit per invoice; staff cannot give one. */
  async addDiscount(
    actor: AuthUser,
    invoiceId: string,
    amountPaise: number,
    reason: string,
  ): Promise<Invoice> {
    const invoice = await this.findInvoice(actor, invoiceId);
    this.assertOpen(invoice);
    const due = invoice.totalPaise - invoice.paidPaise;
    if (amountPaise > due) {
      throw new BadRequestException(
        due > 0
          ? `The discount is more than the ${formatRupees(due)} due`
          : 'Nothing is due on this invoice',
      );
    }
    if (actor.role === 'MANAGER') {
      const { managerDiscountLimitPaise: limit } =
        await this.prisma.library.findUniqueOrThrow({
          where: { id: actor.libraryId },
        });
      const given = -invoice.lines
        .filter((l) => l.kind === 'DISCOUNT')
        .reduce((s, l) => s + l.amountPaise, 0);
      if (given + amountPaise > limit) {
        throw new ForbiddenException(
          limit === 0
            ? 'Only the owner can give discounts (no manager limit is set)'
            : `Managers can give up to ${formatRupees(limit)} per invoice; ${formatRupees(Math.max(0, limit - given))} is left on this one`,
        );
      }
    }
    await this.money(async (tx) => {
      await tx.invoiceLine.create({
        data: {
          invoiceId: invoice.id,
          kind: 'DISCOUNT',
          description: `Discount: ${reason}`,
          amountPaise: -amountPaise,
          createdById: actor.id,
        },
      });
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { totalPaise: { decrement: amountPaise } },
      });
      await this.activity.record(tx, actor, {
        branchId: invoice.branchId,
        action: 'invoice.discount',
        entityType: 'invoice',
        entityId: invoice.id,
        summary: `Discount of ${formatRupees(amountPaise)} on ${formatInvoiceNo(invoice.invoiceNo)} (${invoice.student.name}): ${reason}`,
        data: { amountPaise, reason },
      });
    });
    return this.invoiceDto(invoice.id);
  }

  async addLateFee(
    actor: AuthUser,
    invoiceId: string,
    amountPaise: number,
    reason: string,
  ): Promise<Invoice> {
    const invoice = await this.findInvoice(actor, invoiceId);
    this.assertOpen(invoice);
    await this.money(async (tx) => {
      await tx.invoiceLine.create({
        data: {
          invoiceId: invoice.id,
          kind: 'LATE_FEE',
          description: `Late fee: ${reason}`,
          amountPaise,
          createdById: actor.id,
        },
      });
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { totalPaise: { increment: amountPaise } },
      });
      await this.activity.record(tx, actor, {
        branchId: invoice.branchId,
        action: 'invoice.late_fee',
        entityType: 'invoice',
        entityId: invoice.id,
        summary: `Late fee of ${formatRupees(amountPaise)} on ${formatInvoiceNo(invoice.invoiceNo)} (${invoice.student.name}): ${reason}`,
        data: { amountPaise, reason },
      });
    });
    return this.invoiceDto(invoice.id);
  }

  /** Owner only. An invoice with money on it is voided only after its payments are. */
  async voidInvoice(
    actor: AuthUser,
    invoiceId: string,
    reason: string,
  ): Promise<Invoice> {
    const invoice = await this.findInvoice(actor, invoiceId);
    this.assertOpen(invoice);
    if (invoice.paidPaise > 0) {
      throw new ConflictException(
        'Money was paid on this invoice; void those payments first',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          status: 'VOID',
          voidReason: reason,
          voidedAt: new Date(),
          voidedById: actor.id,
        },
      });
      await this.activity.record(tx, actor, {
        branchId: invoice.branchId,
        action: 'invoice.void',
        entityType: 'invoice',
        entityId: invoice.id,
        summary: `${formatInvoiceNo(invoice.invoiceNo)} (${invoice.student.name}, ${formatRupees(invoice.totalPaise)}) voided: ${reason}`,
        data: { reason },
      });
    });
    return this.invoiceDto(invoice.id);
  }

  /** Owner only: a wrong entry is voided (kept for the record), and its amount is due again. */
  async voidPayment(
    actor: AuthUser,
    paymentId: string,
    reason: string,
  ): Promise<Payment> {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, libraryId: actor.libraryId },
      include: PAYMENT_INCLUDE,
    });
    if (!payment) throw new NotFoundException('Payment not found');
    await this.access.require(actor, payment.branchId, 'view');
    if (payment.voidedAt)
      throw new ConflictException('This payment is already voided');
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.invoice.update({
        where: { id: payment.invoiceId },
        data: { paidPaise: { decrement: payment.amountPaise } },
      });
      const row = await tx.payment.update({
        where: { id: payment.id },
        data: {
          voidedAt: new Date(),
          voidedById: actor.id,
          voidReason: reason,
        },
        include: PAYMENT_INCLUDE,
      });
      await this.activity.record(tx, actor, {
        branchId: payment.branchId,
        action: 'payment.void',
        entityType: 'payment',
        entityId: payment.id,
        summary: `${formatReceiptNo(payment.receiptNo)} (${formatRupees(payment.amountPaise)} from ${payment.student.name}) voided: ${reason}`,
        data: { reason },
      });
      return row;
    });
    return toPayment(updated);
  }

  // ---------------------------------------------------------------- settings

  async settings(actor: AuthUser): Promise<FeeSettings> {
    const library = await this.prisma.library.findUniqueOrThrow({
      where: { id: actor.libraryId },
    });
    return { managerDiscountLimitPaise: library.managerDiscountLimitPaise };
  }

  async updateSettings(
    actor: AuthUser,
    settings: FeeSettings,
  ): Promise<FeeSettings> {
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.library.findUniqueOrThrow({
        where: { id: actor.libraryId },
      });
      await tx.library.update({
        where: { id: actor.libraryId },
        data: { managerDiscountLimitPaise: settings.managerDiscountLimitPaise },
      });
      await this.activity.record(tx, actor, {
        branchId: null,
        action: 'settings.discount_limit',
        entityType: 'library',
        entityId: actor.libraryId,
        summary: `Manager discount limit changed from ${formatRupees(before.managerDiscountLimitPaise)} to ${formatRupees(settings.managerDiscountLimitPaise)}`,
      });
    });
    return this.settings(actor);
  }

  // ---------------------------------------------------------------- helpers

  async invoiceDto(id: string): Promise<Invoice> {
    const row = await this.prisma.invoice.findUniqueOrThrow({
      where: { id },
      include: INVOICE_INCLUDE,
    });
    return toInvoice(row, todayInIndia());
  }

  private async findInvoice(
    actor: AuthUser,
    id: string,
  ): Promise<InvoiceRow & { student: { name: string } }> {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, libraryId: actor.libraryId },
      include: { ...INVOICE_INCLUDE, student: { select: { name: true } } },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    await this.access.require(actor, invoice.branchId, 'view');
    return invoice;
  }

  private assertOpen(invoice: { status: string; invoiceNo: number }) {
    if (invoice.status === 'VOID')
      throw new ConflictException(
        `${formatInvoiceNo(invoice.invoiceNo)} is void`,
      );
  }

  private async hasCharged(
    tx: Tx,
    studentId: string,
    kind: InvoiceLineKind,
  ): Promise<boolean> {
    const count = await tx.invoiceLine.count({
      where: { kind, invoice: { studentId, status: 'OPEN' } },
    });
    return count > 0;
  }

  /** The next invoice or receipt number; the row lock on the library makes concurrent takers queue. */
  private async nextNumber(
    tx: Tx,
    libraryId: string,
    kind: 'invoice' | 'receipt',
  ): Promise<number> {
    const library = await tx.library.update({
      where: { id: libraryId },
      data:
        kind === 'invoice'
          ? { nextInvoiceNo: { increment: 1 } }
          : { nextReceiptNo: { increment: 1 } },
      select: { nextInvoiceNo: true, nextReceiptNo: true },
    });
    return (
      (kind === 'invoice' ? library.nextInvoiceNo : library.nextReceiptNo) - 1
    );
  }

  /** A money transaction; the database's "paid ≤ total" rule catches two payments racing for the same due. */
  private async money<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(work);
    } catch (error) {
      if (isCheckViolation(error, 'invoices_amounts_check')) {
        throw new ConflictException(
          'That is more than what is due now. Refresh and try again.',
        );
      }
      throw error;
    }
  }
}
