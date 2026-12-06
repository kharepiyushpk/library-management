import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import {
  MESSAGE_STATUSES,
  MESSAGE_TEMPLATES,
  PAYMENT_MODE_LABEL,
  addDays,
  daysBetween,
  formatDate,
  formatReceiptNo,
  formatRupees,
  LATEST_SEND_HOUR,
  renderMessage,
  todayInIndia,
  type AuthUser,
  type MessageKind,
  type MessageLanguage,
  type MessagePage,
  type MessagesQueued,
  type MessageStatus,
  type MessagingSettings,
  type NoticeAudience,
} from '@libms/shared';
import type { Env } from '../../config/env.js';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import { PrismaService } from '../../database/prisma.service.js';
import type {
  Message,
  MessagingSettings as SettingsRow,
  Prisma,
} from '../../generated/prisma/client.js';
import { ActivityService } from '../activity/activity.service.js';
import { COUNTED } from '../bookings/booking-mapper.js';
import { BranchAccess } from '../branches/branch-access.service.js';
import { MESSAGES_QUEUE } from '../queue/queue.constants.js';
import {
  MESSAGE_SENDER,
  PermanentSendError,
  type MessageSender,
} from './senders.js';

/** A message about to be queued. */
interface NewMessage {
  libraryId: string;
  branchId: string | null;
  studentId: string;
  kind: MessageKind;
  language: MessageLanguage;
  to: string;
  params: string[];
  dedupeKey?: string;
  sentById?: string;
}

/** The defaults a library starts with (same as the database defaults). */
const DEFAULTS: Omit<SettingsRow, 'libraryId' | 'updatedAt'> = {
  remindersOn: true,
  language: 'EN',
  sendHour: 9,
  feeDaysBefore: [3, 1, 0],
  feeDaysAfter: [1, 3, 7],
  expiryDaysBefore: [3, 1],
  welcomeOn: true,
  receiptOn: true,
};

/** A queued message not picked up after this long is put on the queue again. */
const STALE_AFTER_MS = 10 * 60_000;
const SEND_ATTEMPTS = 4;

/**
 * WhatsApp messages to students. Every message is first a row in `messages` (the outbox and the
 * usage log), then a queue job that sends it, with retries. Reminders carry a dedupe key, so running
 * the daily reminders twice (two servers, a retry, the "run now" button) never sends one twice.
 */
@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
    private readonly activity: ActivityService,
    private readonly config: ConfigService<Env, true>,
    @Inject(MESSAGE_SENDER) private readonly sender: MessageSender,
    @InjectQueue(MESSAGES_QUEUE) private readonly queue: Queue,
  ) {}

  // ----- settings -----

  async settings(libraryId: string): Promise<MessagingSettings> {
    return this.toSettings(await this.settingsRow(libraryId));
  }

  async updateSettings(
    actor: AuthUser,
    input: Omit<MessagingSettings, 'driver'>,
  ): Promise<MessagingSettings> {
    const row = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.messagingSettings.upsert({
        where: { libraryId: actor.libraryId },
        create: { libraryId: actor.libraryId, ...input },
        update: input,
      });
      await this.activity.record(tx, actor, {
        branchId: null,
        action: 'messages.settings',
        entityType: 'library',
        entityId: actor.libraryId,
        summary: `Message settings changed: reminders ${input.remindersOn ? `on at ${input.sendHour}:00` : 'off'}`,
        data: { ...input },
      });
      return saved;
    });
    return this.toSettings(row);
  }

  // ----- sending -----

  /** Welcome message after admission (if turned on). Never fails the admission. */
  async welcome(actor: AuthUser, studentId: string): Promise<void> {
    await this.quietly('welcome', async () => {
      const settings = await this.settingsRow(actor.libraryId);
      if (!settings.welcomeOn) return;
      const student = await this.prisma.student.findFirst({
        where: { id: studentId, libraryId: actor.libraryId },
        include: {
          bookings: {
            where: COUNTED,
            orderBy: { startDate: 'asc' },
            take: 1,
            include: { seat: true, shift: true },
          },
        },
      });
      if (!student || student.messagesOff) return;
      const booking = student.bookings[0];
      await this.queueMessages([
        {
          libraryId: actor.libraryId,
          branchId: student.branchId,
          studentId,
          kind: 'WELCOME',
          language: settings.language,
          to: student.whatsapp ?? student.phone,
          params: [
            student.name,
            await this.libraryName(actor.libraryId),
            String(student.admissionNo),
            booking
              ? `${booking.seat.label}, ${booking.shift.name} from ${formatDate(fromDbDate(booking.startDate))}`
              : 'to be given at the desk',
          ],
          dedupeKey: `welcome:${studentId}`,
          sentById: actor.id,
        },
      ]);
    });
  }

  /** Receipt message after a payment (if turned on). Never fails the payment. */
  async receipt(actor: AuthUser, paymentId: string): Promise<void> {
    await this.quietly('receipt', async () => {
      const settings = await this.settingsRow(actor.libraryId);
      if (!settings.receiptOn) return;
      const payment = await this.prisma.payment.findFirst({
        where: { id: paymentId, libraryId: actor.libraryId },
        include: { invoice: true, student: true },
      });
      if (!payment || payment.student.messagesOff) return;
      const { student, invoice } = payment;
      await this.queueMessages([
        {
          libraryId: actor.libraryId,
          branchId: payment.branchId,
          studentId: student.id,
          kind: 'RECEIPT',
          language: settings.language,
          to: student.whatsapp ?? student.phone,
          params: [
            student.name,
            formatRupees(payment.amountPaise),
            PAYMENT_MODE_LABEL[payment.mode],
            await this.libraryName(actor.libraryId),
            formatReceiptNo(payment.receiptNo),
            formatRupees(invoice.totalPaise - invoice.paidPaise),
          ],
          dedupeKey: `receipt:${payment.id}`,
          sentById: actor.id,
        },
      ]);
    });
  }

  /** "Send reminder" on an invoice: once a day at most. */
  async remindInvoice(
    actor: AuthUser,
    invoiceId: string,
  ): Promise<MessagesQueued> {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, libraryId: actor.libraryId },
      include: { student: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    await this.access.require(actor, invoice.branchId, 'view');
    const { student } = invoice;
    if (invoice.status === 'VOID' || invoice.paidPaise >= invoice.totalPaise)
      throw new ConflictException('Nothing is due on this invoice');
    if (student.messagesOff)
      throw new ConflictException(
        `${student.name} has turned off messages from the library`,
      );
    const today = todayInIndia();
    const settings = await this.settingsRow(actor.libraryId);
    const message = this.feeReminder(
      invoice,
      student,
      await this.libraryName(actor.libraryId),
      settings.language,
      today,
    );
    const queued = await this.queueMessages([
      {
        ...message,
        dedupeKey: `manual:${invoice.id}:${today}`,
        sentById: actor.id,
      },
    ]);
    if (queued === 0)
      throw new ConflictException(
        `A reminder for this invoice was already sent to ${student.name} today`,
      );
    return { queued, skipped: 0 };
  }

  /** A notice (holiday, rule change) to the chosen students of a branch. */
  async notice(
    actor: AuthUser,
    input: {
      branchId: string;
      audience: NoticeAudience;
      shiftId?: string;
      text: string;
    },
  ): Promise<MessagesQueued> {
    const branch = await this.access.require(actor, input.branchId, 'view');
    const today = todayInIndia();
    const covering: Prisma.BookingWhereInput = {
      ...COUNTED,
      branchId: branch.id,
      startDate: { lte: toDbDate(today) },
      endDate: { gte: toDbDate(today) },
      ...(input.audience === 'shift' ? { shiftId: input.shiftId } : {}),
    };
    const where: Prisma.StudentWhereInput = {
      libraryId: actor.libraryId,
      status: 'ACTIVE',
      ...(input.audience === 'dues'
        ? {
            branchId: branch.id,
            invoices: {
              some: {
                status: 'OPEN',
                paidPaise: { lt: this.prisma.invoice.fields.totalPaise },
              },
            },
          }
        : { bookings: { some: covering } }),
    };
    const [students, library, settings] = await Promise.all([
      this.prisma.student.findMany({ where }),
      this.prisma.library.findUniqueOrThrow({
        where: { id: actor.libraryId },
      }),
      this.settingsRow(actor.libraryId),
    ]);
    const receiving = students.filter((s) => !s.messagesOff);
    const queued = await this.queueMessages(
      receiving.map((student) => ({
        libraryId: actor.libraryId,
        branchId: branch.id,
        studentId: student.id,
        kind: 'NOTICE' as const,
        language: settings.language,
        to: student.whatsapp ?? student.phone,
        params: [library.name, input.text],
        sentById: actor.id,
      })),
    );
    await this.activity.record(this.prisma, actor, {
      branchId: branch.id,
      action: 'messages.notice',
      entityType: 'branch',
      entityId: branch.id,
      summary: `Notice sent to ${queued} student${queued === 1 ? '' : 's'} of ${branch.name}: "${input.text.slice(0, 80)}${input.text.length > 80 ? '…' : ''}"`,
      data: { audience: input.audience, shiftId: input.shiftId ?? null },
    });
    return { queued, skipped: students.length - receiving.length };
  }

  /**
   * The day's fee and plan-expiry reminders for one library, as its settings say. Safe to run any
   * number of times a day: each reminder has a dedupe key.
   */
  async runReminders(
    libraryId: string,
    today = todayInIndia(),
  ): Promise<MessagesQueued> {
    const settings = await this.settingsRow(libraryId);
    const library = await this.prisma.library.findUniqueOrThrow({
      where: { id: libraryId },
    });
    const reachable = { status: 'ACTIVE', messagesOff: false } as const;
    const messages: NewMessage[] = [];

    // Fees: due in N days (0 = today), or N days late, and not fully paid.
    const dueDates = [
      ...settings.feeDaysBefore.map((d) => addDays(today, d)),
      ...settings.feeDaysAfter.map((d) => addDays(today, -d)),
    ];
    const invoices = dueDates.length
      ? await this.prisma.invoice.findMany({
          where: {
            libraryId,
            status: 'OPEN',
            paidPaise: { lt: this.prisma.invoice.fields.totalPaise },
            dueDate: { in: dueDates.map(toDbDate) },
            student: reachable,
          },
          include: { student: true },
        })
      : [];
    for (const invoice of invoices) {
      const due = fromDbDate(invoice.dueDate);
      const offset = daysBetween(today, due);
      const wanted =
        offset >= 0
          ? settings.feeDaysBefore.includes(offset)
          : settings.feeDaysAfter.includes(-offset);
      if (!wanted) continue;
      messages.push({
        ...this.feeReminder(
          invoice,
          invoice.student,
          library.name,
          settings.language,
          today,
        ),
        dedupeKey: `fee:${invoice.id}:${due}:${offset}`,
      });
    }

    // Plans ending in N days with nothing booked after them.
    const endDates = settings.expiryDaysBefore.map((d) => addDays(today, d));
    const ending = endDates.length
      ? await this.prisma.booking.findMany({
          where: {
            libraryId,
            ...COUNTED,
            endDate: { in: endDates.map(toDbDate) },
            student: reachable,
          },
          include: { student: true, seat: true, plan: true },
        })
      : [];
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
    for (const booking of ending) {
      const end = fromDbDate(booking.endDate);
      const renewed = later.some(
        (next) =>
          next.studentId === booking.studentId &&
          fromDbDate(next.startDate) > end,
      );
      if (renewed) continue;
      messages.push({
        libraryId,
        branchId: booking.branchId,
        studentId: booking.studentId,
        kind: 'PLAN_EXPIRY',
        language: settings.language,
        to: booking.student.whatsapp ?? booking.student.phone,
        params: [
          booking.student.name,
          booking.plan.name,
          library.name,
          booking.seat.label,
          formatDate(end),
        ],
        dedupeKey: `expiry:${booking.id}:${end}:${daysBetween(today, end)}`,
      });
    }

    const queued = await this.queueMessages(messages);
    return { queued, skipped: messages.length - queued };
  }

  /** The libraries whose reminders go out at this hour (India time): defaults to 9 for new ones. */
  /**
   * Libraries whose reminders are due by this hour: from their send hour until 9 pm. Later ticks of
   * the same day find nothing new (every reminder has a dedupe key), so a run the server missed
   * while asleep (free hosting sleeps when idle) still goes out once it wakes.
   */
  async librariesDueAt(hour: number): Promise<string[]> {
    if (hour > LATEST_SEND_HOUR) return [];
    const libraries = await this.prisma.library.findMany({
      where: {
        status: { not: 'SUSPENDED' },
        OR: [
          { messagingSettings: { remindersOn: true, sendHour: { lte: hour } } },
          ...(hour >= DEFAULTS.sendHour
            ? [{ messagingSettings: { is: null } }]
            : []),
        ],
      },
      select: { id: true },
    });
    return libraries.map((l) => l.id);
  }

  /** Messages still queued after a while (a crash between saving and queueing): queue them again. */
  async requeueStale(): Promise<number> {
    const stale = await this.prisma.message.findMany({
      where: {
        status: 'QUEUED',
        createdAt: { lt: new Date(Date.now() - STALE_AFTER_MS) },
      },
      select: { id: true },
      take: 500,
    });
    await this.enqueue(stale.map((m) => m.id));
    return stale.length;
  }

  /**
   * Sends one queued message (the queue worker calls this). Returns normally when the message is
   * done (sent, or failed for good); throws to have the queue try again later.
   */
  async deliver(messageId: string, lastAttempt: boolean): Promise<void> {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (!message || message.status !== 'QUEUED') return;
    await this.prisma.message.update({
      where: { id: messageId },
      data: { attempts: { increment: 1 } },
    });
    try {
      const result = await this.sender.send({
        id: message.id,
        channel: message.channel,
        to: message.to,
        language: message.language,
        template: message.template,
        params: message.params as string[],
        body: message.body,
      });
      await this.prisma.message.update({
        where: { id: messageId },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          error: null,
          providerMessageId: result.providerMessageId ?? null,
        },
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const final = lastAttempt || error instanceof PermanentSendError;
      await this.prisma.message.update({
        where: { id: messageId },
        data: {
          error: reason.slice(0, 500),
          ...(final ? { status: 'FAILED' } : {}),
        },
      });
      if (!final) throw error;
    }
  }

  // ----- log -----

  async list(
    actor: AuthUser,
    query: {
      branchId?: string;
      status?: MessageStatus;
      kind?: MessageKind;
      studentId?: string;
      page: number;
      pageSize: number;
    },
  ): Promise<MessagePage> {
    if (query.branchId)
      await this.access.require(actor, query.branchId, 'view');
    const branchIds =
      actor.role === 'OWNER'
        ? null
        : (
            await this.prisma.userBranch.findMany({
              where: { userId: actor.id },
              select: { branchId: true },
            })
          ).map((b) => b.branchId);
    const scope: Prisma.MessageWhereInput = {
      libraryId: actor.libraryId,
      ...(query.branchId
        ? { branchId: query.branchId }
        : branchIds
          ? { branchId: { in: branchIds } }
          : {}),
    };
    const where: Prisma.MessageWhereInput = {
      ...scope,
      ...(query.status ? { status: query.status } : {}),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.studentId ? { studentId: query.studentId } : {}),
    };
    const startOfToday = new Date(`${todayInIndia()}T00:00:00+05:30`);
    const [total, rows, counts] = await Promise.all([
      this.prisma.message.count({ where }),
      this.prisma.message.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { student: { select: { name: true } } },
      }),
      this.prisma.message.groupBy({
        by: ['status'],
        where: { ...scope, createdAt: { gte: startOfToday } },
        _count: true,
      }),
    ]);
    const senderIds = [
      ...new Set(rows.map((r) => r.sentById).filter((id) => id !== null)),
    ];
    const senders = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: senderIds } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    const today = Object.fromEntries(
      MESSAGE_STATUSES.map((s) => [
        s,
        counts.find((c) => c.status === s)?._count ?? 0,
      ]),
    ) as Record<MessageStatus, number>;
    return {
      items: rows.map((row) => ({
        id: row.id,
        branchId: row.branchId,
        studentId: row.studentId,
        studentName: row.student?.name ?? null,
        kind: row.kind,
        channel: row.channel,
        language: row.language,
        to: row.to,
        body: row.body,
        status: row.status,
        error: row.error,
        attempts: row.attempts,
        sentByName: row.sentById ? (senders.get(row.sentById) ?? null) : null,
        createdAt: row.createdAt.toISOString(),
        sentAt: row.sentAt?.toISOString() ?? null,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      today,
    };
  }

  // ----- internals -----

  private feeReminder(
    invoice: {
      branchId: string;
      totalPaise: number;
      paidPaise: number;
      dueDate: Date;
    },
    student: {
      id: string;
      libraryId: string;
      name: string;
      phone: string;
      whatsapp: string | null;
    },
    libraryName: string,
    language: MessageLanguage,
    today: string,
  ): NewMessage {
    const due = fromDbDate(invoice.dueDate);
    const offset = daysBetween(today, due);
    const amount = formatRupees(invoice.totalPaise - invoice.paidPaise);
    const base = {
      libraryId: student.libraryId,
      branchId: invoice.branchId,
      studentId: student.id,
      language,
      to: student.whatsapp ?? student.phone,
    };
    if (offset > 0)
      return {
        ...base,
        kind: 'FEE_DUE_SOON',
        params: [student.name, amount, libraryName, formatDate(due)],
      };
    if (offset === 0)
      return {
        ...base,
        kind: 'FEE_DUE_TODAY',
        params: [student.name, amount, libraryName],
      };
    return {
      ...base,
      kind: 'FEE_OVERDUE',
      params: [
        student.name,
        amount,
        libraryName,
        formatDate(due),
        String(-offset),
      ],
    };
  }

  /** Saves the messages (skipping dedupe keys already used) and queues the new ones. */
  private async queueMessages(messages: NewMessage[]): Promise<number> {
    if (messages.length === 0) return 0;
    const created: Pick<Message, 'id'>[] =
      await this.prisma.message.createManyAndReturn({
        data: messages.map((m) => ({
          libraryId: m.libraryId,
          branchId: m.branchId,
          studentId: m.studentId,
          kind: m.kind,
          channel: 'WHATSAPP' as const,
          language: m.language,
          to: m.to,
          template: MESSAGE_TEMPLATES[m.kind].name,
          params: m.params,
          body: renderMessage(m.kind, m.language, m.params),
          dedupeKey: m.dedupeKey ?? null,
          sentById: m.sentById ?? null,
        })),
        skipDuplicates: true,
        select: { id: true },
      });
    await this.enqueue(created.map((m) => m.id));
    return created.length;
  }

  private async enqueue(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.queue.addBulk(
      ids.map((id) => ({
        name: 'send',
        data: { messageId: id },
        opts: {
          jobId: id,
          attempts: SEND_ATTEMPTS,
          backoff: { type: 'exponential', delay: 60_000 },
        },
      })),
    );
  }

  private async libraryName(libraryId: string): Promise<string> {
    const library = await this.prisma.library.findUniqueOrThrow({
      where: { id: libraryId },
      select: { name: true },
    });
    return library.name;
  }

  private async settingsRow(libraryId: string): Promise<SettingsRow> {
    const row = await this.prisma.messagingSettings.findUnique({
      where: { libraryId },
    });
    return row ?? { libraryId, updatedAt: new Date(0), ...DEFAULTS };
  }

  private toSettings(row: SettingsRow): MessagingSettings {
    return {
      remindersOn: row.remindersOn,
      language: row.language,
      sendHour: row.sendHour,
      feeDaysBefore: row.feeDaysBefore,
      feeDaysAfter: row.feeDaysAfter,
      expiryDaysBefore: row.expiryDaysBefore,
      welcomeOn: row.welcomeOn,
      receiptOn: row.receiptOn,
      driver: this.config.get('MESSAGING_DRIVER', { infer: true }),
    };
  }

  /** Messages that follow another action must never make that action fail. */
  private async quietly(what: string, work: () => Promise<void>) {
    try {
      await work();
    } catch (error) {
      this.logger.error(`Could not queue the ${what} message`, error);
    }
  }
}
