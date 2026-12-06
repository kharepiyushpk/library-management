import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectDisk, StorageDisk, detectContentType } from '@nestjs/storage';
import { randomUUID } from 'node:crypto';
import {
  EXPIRING_DAYS,
  ID_PROOF_MAX_BYTES,
  ID_PROOF_TYPES_ALLOWED,
  PHOTO_MAX_BYTES,
  PHOTO_TYPES,
  addDays,
  daysBetween,
  todayInIndia,
  type AuthUser,
  type IdProofType,
  type Membership,
  type Student as StudentDto,
  type StudentFilter,
  type StudentPage,
  type StudentStatus,
  type StudentSummary,
} from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import {
  isExclusionViolation,
  isUniqueViolation,
  retryOnWriteConflict,
} from '../../common/utils/prisma-errors.js';
import type { Prisma, Student } from '../../generated/prisma/client.js';
import { BranchAccess } from '../branches/branch-access.service.js';
import { FeesService } from '../fees/fees.service.js';
import { MessagingService } from '../messaging/messaging.service.js';
import {
  BOOKING_INCLUDE,
  COUNTED,
  toBooking,
  type BookingRow,
} from '../bookings/booking-mapper.js';
import {
  BookingsService,
  type BookingRequest,
} from '../bookings/bookings.service.js';

export interface CreateStudentData {
  branchId: string;
  name: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  guardianName?: string;
  guardianPhone?: string;
  examGoal?: string;
  dateOfBirth?: string;
  idProofType?: IdProofType;
  idProofLast4?: string;
  notes?: string;
  joinedOn?: string;
  booking?: BookingRequest;
}

export type UpdateStudentData = {
  [
    K in keyof Omit<
      CreateStudentData,
      'branchId' | 'name' | 'phone' | 'joinedOn' | 'booking'
    >
  ]?: CreateStudentData[K] | null;
} & { name?: string; phone?: string; messagesOff?: boolean };

export interface ListStudentsQuery {
  branchId?: string;
  shiftId?: string;
  filter: StudentFilter;
  q?: string;
  page: number;
  pageSize: number;
}

export type StudentFileKind = 'photo' | 'id-proof';

/** File extension for each accepted upload type (the key keeps it so downloads open right). */
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const FILE_RULES = {
  photo: {
    column: 'photoKey',
    maxBytes: PHOTO_MAX_BYTES,
    types: PHOTO_TYPES as readonly string[],
    label: 'Photo',
  },
  'id-proof': {
    column: 'idProofKey',
    maxBytes: ID_PROOF_MAX_BYTES,
    types: ID_PROOF_TYPES_ALLOWED as readonly string[],
    label: 'ID proof',
  },
} as const;

const WITH_BRANCH = { branch: { select: { name: true } } } as const;
type StudentRow = Student & { branch: { name: string } };

/** Membership from a student's counted bookings (see MEMBERSHIPS). */
export function membershipOf(
  bookings: Pick<BookingRow, 'startDate' | 'endDate'>[],
  today: string,
): Membership {
  if (bookings.length === 0) return 'NO_SEAT';
  const spans = bookings.map((b) => ({
    start: fromDbDate(b.startDate),
    end: fromDbDate(b.endDate),
  }));
  const current = spans.filter((s) => s.start <= today && s.end >= today);
  const future = spans.some((s) => s.start > today);
  if (current.length > 0) {
    const lastDay = current
      .map((s) => s.end)
      .sort()
      .at(-1)!;
    return !future && daysBetween(today, lastDay) <= EXPIRING_DAYS
      ? 'EXPIRING'
      : 'ACTIVE';
  }
  return future ? 'UPCOMING' : 'EXPIRED';
}

/** The booking to show for a student: the one covering today, else the next, else the last. */
function currentOf(bookings: BookingRow[], today: string): BookingRow | null {
  const sorted = [...bookings].sort(
    (a, b) => a.startDate.getTime() - b.startDate.getTime(),
  );
  return (
    sorted.find(
      (b) => fromDbDate(b.startDate) <= today && fromDbDate(b.endDate) >= today,
    ) ??
    sorted.find((b) => fromDbDate(b.startDate) > today) ??
    sorted.at(-1) ??
    null
  );
}

/** Students (members) of the branches the caller works at. */
@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
    private readonly bookings: BookingsService,
    private readonly fees: FeesService,
    private readonly messaging: MessagingService,
    @InjectDisk('private') private readonly disk: StorageDisk,
  ) {}

  /** Admission: the next admission number, and optionally a seat in the same transaction. */
  async create(actor: AuthUser, data: CreateStudentData): Promise<StudentDto> {
    await this.access.require(actor, data.branchId, 'view');
    const { booking, joinedOn, dateOfBirth, ...fields } = data;
    for (let attempt = 0; ; attempt++) {
      try {
        const id = await retryOnWriteConflict(() =>
          this.prisma.$transaction(async (tx) => {
            const last = await tx.student.aggregate({
              where: { libraryId: actor.libraryId },
              _max: { admissionNo: true },
            });
            const student = await tx.student.create({
              data: {
                ...fields,
                libraryId: actor.libraryId,
                admissionNo: (last._max.admissionNo ?? 0) + 1,
                joinedOn: toDbDate(
                  joinedOn ?? booking?.startDate ?? todayInIndia(),
                ),
                dateOfBirth: dateOfBirth ? toDbDate(dateOfBirth) : null,
                createdById: actor.id,
              },
            });
            if (booking) await this.bookings.book(tx, actor, student, booking);
            return student.id;
          }),
        );
        await this.messaging.welcome(actor, id);
        return this.get(actor, id);
      } catch (error) {
        if (isExclusionViolation(error)) {
          throw new ConflictException(
            'That seat was just booked by someone else. Refresh and try again.',
          );
        }
        if (isUniqueViolation(error)) {
          const target = JSON.stringify(error.meta ?? {});
          // Two admissions at once can pick the same number: try again with the next one.
          if (target.includes('admission') && attempt < 2) continue;
          if (target.includes('phone')) {
            const existing = await this.prisma.student.findFirst({
              where: { libraryId: actor.libraryId, phone: data.phone },
            });
            throw new ConflictException(
              `This mobile number belongs to ${existing?.name ?? 'another student'}${existing ? ` (#${existing.admissionNo})` : ''}`,
            );
          }
        }
        throw error;
      }
    }
  }

  async list(actor: AuthUser, query: ListStudentsQuery): Promise<StudentPage> {
    const today = todayInIndia();
    const where: Prisma.StudentWhereInput = {
      libraryId: actor.libraryId,
      branch: this.access.visibleWhere(actor),
      ...(query.branchId ? { branchId: query.branchId } : {}),
      AND: [
        this.filterWhere(query.filter, today),
        this.searchWhere(query.q),
        this.shiftWhere(query.shiftId, today),
      ],
    };
    const [total, students] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.findMany({
        where,
        orderBy: { admissionNo: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          ...WITH_BRANCH,
          // The latest few are enough to tell the membership and the seat to show.
          bookings: {
            where: COUNTED,
            orderBy: { endDate: 'desc' },
            take: 6,
            include: BOOKING_INCLUDE,
          },
        },
      }),
    ]);
    const dues = await this.fees.dueByStudent(students.map((s) => s.id));
    return {
      items: students.map((s) =>
        this.toSummary(s, s.bookings, today, dues.get(s.id) ?? 0),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async get(actor: AuthUser, id: string): Promise<StudentDto> {
    const student = await this.findStudent(actor, id);
    const bookings = await this.prisma.booking.findMany({
      where: { studentId: id },
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
      include: BOOKING_INCLUDE,
    });
    const today = todayInIndia();
    const counted = bookings.filter((b) => b.status !== 'CANCELLED');
    const dues = await this.fees.dueByStudent([id]);
    return {
      ...this.toSummary(student, counted, today, dues.get(id) ?? 0),
      whatsapp: student.whatsapp,
      email: student.email,
      address: student.address,
      guardianName: student.guardianName,
      guardianPhone: student.guardianPhone,
      examGoal: student.examGoal,
      dateOfBirth: student.dateOfBirth ? fromDbDate(student.dateOfBirth) : null,
      idProofType: student.idProofType,
      idProofLast4: student.idProofLast4,
      hasIdProof: student.idProofKey !== null,
      notes: student.notes,
      messagesOff: student.messagesOff,
      createdAt: student.createdAt.toISOString(),
      bookings: bookings.map(toBooking),
    };
  }

  async update(
    actor: AuthUser,
    id: string,
    data: UpdateStudentData,
  ): Promise<StudentDto> {
    await this.findStudent(actor, id);
    const { dateOfBirth, ...fields } = data;
    try {
      await this.prisma.student.update({
        where: { id },
        data: {
          ...fields,
          ...(dateOfBirth !== undefined
            ? { dateOfBirth: dateOfBirth ? toDbDate(dateOfBirth) : null }
            : {}),
        },
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'This mobile number belongs to another student',
        );
      throw error;
    }
    return this.get(actor, id);
  }

  /** LEFT ends their seats today (later bookings are cancelled); BLOCKED stops new bookings; ACTIVE undoes both. */
  async setStatus(
    actor: AuthUser,
    id: string,
    status: StudentStatus,
  ): Promise<StudentDto> {
    const student = await this.findStudent(actor, id);
    if (student.status === status) return this.get(actor, id);
    await this.prisma.$transaction(async (tx) => {
      if (status === 'LEFT')
        await this.bookings.endForLeaving(tx, actor, id, todayInIndia());
      await tx.student.update({ where: { id }, data: { status } });
    });
    return this.get(actor, id);
  }

  /**
   * Owner only: removes the student, their bookings, unpaid invoices and files. A student who has
   * paid anything stays (money records are never deleted); mark them as left instead.
   */
  async remove(actor: AuthUser, id: string): Promise<void> {
    const student = await this.findStudent(actor, id);
    if (await this.prisma.payment.count({ where: { studentId: id } })) {
      throw new ConflictException(
        `${student.name} has payments on record, so they cannot be deleted. Mark them as left instead.`,
      );
    }
    await this.prisma.$transaction([
      this.prisma.invoice.deleteMany({ where: { studentId: id } }),
      this.prisma.student.delete({ where: { id } }),
    ]);
    const keys = [student.photoKey, student.idProofKey].filter(
      (key): key is string => key !== null,
    );
    if (keys.length > 0) await this.disk.delete(keys).catch(() => undefined);
  }

  /** Stores a photo or ID proof after checking its real type from its bytes; replaces the old one. */
  async saveFile(
    actor: AuthUser,
    id: string,
    kind: StudentFileKind,
    file: { buffer: Buffer; size: number } | undefined,
  ): Promise<StudentDto> {
    const student = await this.findStudent(actor, id);
    const rule = FILE_RULES[kind];
    if (!file?.buffer?.length)
      throw new BadRequestException(
        `Attach the ${rule.label.toLowerCase()} as "file"`,
      );
    if (file.size > rule.maxBytes) {
      throw new PayloadTooLargeException(
        `${rule.label} must be at most ${rule.maxBytes / 1024 / 1024} MB`,
      );
    }
    const type = detectContentType(file.buffer);
    if (!type || !rule.types.includes(type)) {
      throw new BadRequestException(
        `${rule.label} must be ${kind === 'photo' ? 'a JPG, PNG or WebP image' : 'a JPG, PNG or WebP image, or a PDF'}`,
      );
    }
    const key = `students/${actor.libraryId}/${student.id}/${kind}-${randomUUID()}${EXTENSIONS[type] ?? ''}`;
    await this.disk.put(key, file.buffer, { contentType: type });
    const old = student[rule.column];
    await this.prisma.student.update({
      where: { id },
      data: { [rule.column]: key },
    });
    if (old) await this.disk.delete(old).catch(() => undefined);
    return this.get(actor, id);
  }

  async removeFile(
    actor: AuthUser,
    id: string,
    kind: StudentFileKind,
  ): Promise<void> {
    const student = await this.findStudent(actor, id);
    const key = student[FILE_RULES[kind].column];
    if (!key) return;
    await this.prisma.student.update({
      where: { id },
      data: { [FILE_RULES[kind].column]: null },
    });
    await this.disk.delete(key).catch(() => undefined);
  }

  /** The storage key of a student's file, for serving; 404 when there is none. */
  async fileKey(
    actor: AuthUser,
    id: string,
    kind: StudentFileKind,
  ): Promise<{ key: string; name: string }> {
    const student = await this.findStudent(actor, id);
    const key = student[FILE_RULES[kind].column];
    if (!key)
      throw new NotFoundException(
        `No ${FILE_RULES[kind].label.toLowerCase()} uploaded`,
      );
    return {
      key,
      name: `${student.admissionNo}-${kind}${key.slice(key.lastIndexOf('.'))}`,
    };
  }

  get storage(): StorageDisk {
    return this.disk;
  }

  // ----- internals -----

  private async findStudent(actor: AuthUser, id: string): Promise<StudentRow> {
    const student = await this.prisma.student.findFirst({
      where: { id, libraryId: actor.libraryId },
      include: WITH_BRANCH,
    });
    if (!student) throw new NotFoundException('Student not found');
    await this.access.require(actor, student.branchId, 'view');
    return student;
  }

  private toSummary(
    student: StudentRow,
    counted: BookingRow[],
    today: string,
    duePaise: number,
  ): StudentSummary {
    const current = currentOf(counted, today);
    return {
      id: student.id,
      branchId: student.branchId,
      branchName: student.branch.name,
      admissionNo: student.admissionNo,
      name: student.name,
      phone: student.phone,
      status: student.status,
      membership: membershipOf(counted, today),
      hasPhoto: student.photoKey !== null,
      currentBooking: current ? toBooking(current) : null,
      joinedOn: fromDbDate(student.joinedOn),
      duePaise,
    };
  }

  private filterWhere(
    filter: StudentFilter,
    today: string,
  ): Prisma.StudentWhereInput {
    const day = toDbDate(today);
    const covering: Prisma.BookingWhereInput = {
      ...COUNTED,
      startDate: { lte: day },
      endDate: { gte: day },
    };
    const later: Prisma.BookingWhereInput = {
      ...COUNTED,
      startDate: { gt: day },
    };
    switch (filter) {
      case 'all':
        return {};
      case 'left':
        return { status: 'LEFT' };
      case 'blocked':
        return { status: 'BLOCKED' };
      case 'active':
        return { status: 'ACTIVE', bookings: { some: covering } };
      case 'expiring':
        return {
          status: 'ACTIVE',
          AND: [
            {
              bookings: {
                some: {
                  ...covering,
                  endDate: {
                    gte: day,
                    lte: toDbDate(addDays(today, EXPIRING_DAYS)),
                  },
                },
              },
            },
            {
              bookings: {
                none: {
                  ...covering,
                  endDate: { gt: toDbDate(addDays(today, EXPIRING_DAYS)) },
                },
              },
            },
            { bookings: { none: later } },
          ],
        };
      case 'upcoming':
        return {
          status: 'ACTIVE',
          AND: [
            { bookings: { none: covering } },
            { bookings: { some: later } },
          ],
        };
      case 'expired':
        return {
          status: 'ACTIVE',
          AND: [
            { bookings: { some: COUNTED } },
            { bookings: { none: { ...COUNTED, endDate: { gte: day } } } },
          ],
        };
      case 'no-seat':
        return { status: 'ACTIVE', bookings: { none: COUNTED } };
      case 'dues':
        return {
          invoices: {
            some: {
              status: 'OPEN',
              paidPaise: { lt: this.prisma.invoice.fields.totalPaise },
            },
          },
        };
    }
  }

  private searchWhere(q?: string): Prisma.StudentWhereInput {
    if (!q) return {};
    const digits = q.replace(/\D/g, '');
    const or: Prisma.StudentWhereInput[] = [
      { name: { contains: q, mode: 'insensitive' } },
    ];
    if (digits.length >= 3) or.push({ phone: { contains: digits.slice(-10) } });
    if (/^#?\d{1,9}$/.test(q.trim()))
      or.push({ admissionNo: Number(q.trim().replace('#', '')) });
    return { OR: or };
  }

  private shiftWhere(
    shiftId: string | undefined,
    today: string,
  ): Prisma.StudentWhereInput {
    if (!shiftId) return {};
    return {
      bookings: {
        some: { ...COUNTED, shiftId, endDate: { gte: toDbDate(today) } },
      },
    };
  }
}
