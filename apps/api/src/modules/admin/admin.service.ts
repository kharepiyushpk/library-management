import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { todayInIndia, type AdminLibrary, type AuthUser } from '@libms/shared';
import { fromDbDate, toDbDate } from '../../common/utils/dates.js';
import { PrismaService } from '../../database/prisma.service.js';
import { COUNTED } from '../bookings/booking-mapper.js';

/**
 * The platform admin's view across every library (the only code that reads more than one tenant):
 * who signed up, how much they use it, and suspending a library that stopped paying.
 */
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async libraries(): Promise<AdminLibrary[]> {
    const today = toDbDate(todayInIndia());
    const monthStart = new Date(
      `${todayInIndia().slice(0, 7)}-01T00:00:00+05:30`,
    );
    const [
      libraries,
      owners,
      branches,
      students,
      active,
      staff,
      lastPayments,
      messages,
    ] = await Promise.all([
      this.prisma.library.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.user.findMany({
        where: { role: 'OWNER' },
        orderBy: { createdAt: 'asc' },
        select: { libraryId: true, name: true, email: true, phone: true },
      }),
      this.prisma.branch.groupBy({ by: ['libraryId'], _count: true }),
      this.prisma.student.groupBy({ by: ['libraryId'], _count: true }),
      this.prisma.booking.findMany({
        where: {
          ...COUNTED,
          startDate: { lte: today },
          endDate: { gte: today },
        },
        distinct: ['studentId'],
        select: { libraryId: true },
      }),
      this.prisma.user.groupBy({
        by: ['libraryId'],
        where: { role: { in: ['MANAGER', 'STAFF'] } },
        _count: true,
      }),
      this.prisma.payment.groupBy({
        by: ['libraryId'],
        where: { voidedAt: null },
        _max: { paidOn: true },
      }),
      this.prisma.message.groupBy({
        by: ['libraryId'],
        where: { createdAt: { gte: monthStart } },
        _count: true,
      }),
    ]);
    const count = (rows: { libraryId: string; _count: number }[], id: string) =>
      rows.find((r) => r.libraryId === id)?._count ?? 0;
    return libraries.map((library) => {
      const owner = owners.find((o) => o.libraryId === library.id);
      const paid = lastPayments.find((p) => p.libraryId === library.id)?._max
        .paidOn;
      return {
        id: library.id,
        name: library.name,
        status: library.status,
        createdAt: library.createdAt.toISOString(),
        ownerName: owner?.name ?? null,
        ownerEmail: owner?.email ?? null,
        ownerPhone: owner?.phone ?? null,
        branches: count(branches, library.id),
        students: count(students, library.id),
        activeStudents: active.filter((b) => b.libraryId === library.id).length,
        staff: count(staff, library.id),
        lastPaymentOn: paid ? fromDbDate(paid) : null,
        messagesThisMonth: count(messages, library.id),
      };
    });
  }

  /** Suspending signs the library's users out at their next request (the token check refuses them). */
  async setStatus(
    admin: AuthUser,
    libraryId: string,
    status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED',
  ): Promise<AdminLibrary> {
    if (status === 'SUSPENDED' && libraryId === admin.libraryId)
      throw new ConflictException('You cannot suspend your own library');
    const updated = await this.prisma.library.updateMany({
      where: { id: libraryId },
      data: { status },
    });
    if (updated.count === 0) throw new NotFoundException('Library not found');
    const all = await this.libraries();
    return all.find((l) => l.id === libraryId)!;
  }
}
