import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser, Branch, BranchSummary, Holiday } from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { rethrowUniqueViolation } from '../../common/utils/prisma-errors.js';
import { BranchAccess } from './branch-access.service.js';
import { toDbDate } from '../../common/utils/dates.js';
import { toBranch, toBranchSummary, toHoliday } from './branch-mapper.js';

export interface CreateBranchData {
  name: string;
  address?: string;
  city?: string;
  pincode?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  openTime?: number;
  closeTime?: number;
  open24Hours: boolean;
  rules?: string;
}

export type UpdateBranchData = {
  [K in Exclude<keyof CreateBranchData, 'name' | 'open24Hours'>]?:
    CreateBranchData[K] | null;
} & { name?: string; open24Hours?: boolean; isActive?: boolean };

const DUPLICATE_NAME = 'A branch with this name already exists';
const COUNTS = {
  _count: { select: { floors: true, seats: true, shifts: true, plans: true } },
} as const;

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
  ) {}

  async list(actor: AuthUser): Promise<BranchSummary[]> {
    const branches = await this.prisma.branch.findMany({
      where: this.access.visibleWhere(actor),
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      include: COUNTS,
    });
    return branches.map(toBranchSummary);
  }

  async get(actor: AuthUser, id: string): Promise<BranchSummary> {
    await this.access.require(actor, id, 'view');
    const branch = await this.prisma.branch.findUniqueOrThrow({
      where: { id },
      include: COUNTS,
    });
    return toBranchSummary(branch);
  }

  /**
   * Owner only. The library's first branch is given to every manager and staff login that has none,
   * so a single-branch library works without assigning anyone.
   */
  async create(actor: AuthUser, data: CreateBranchData): Promise<Branch> {
    const { openTime, closeTime, ...rest } = data;
    try {
      const branch = await this.prisma.$transaction(async (tx) => {
        const isFirst =
          (await tx.branch.count({ where: { libraryId: actor.libraryId } })) ===
          0;
        const created = await tx.branch.create({
          data: {
            ...rest,
            libraryId: actor.libraryId,
            openMinute: data.open24Hours ? null : (openTime ?? null),
            closeMinute: data.open24Hours ? null : (closeTime ?? null),
          },
        });
        if (isFirst) {
          const staff = await tx.user.findMany({
            where: {
              libraryId: actor.libraryId,
              role: { in: ['MANAGER', 'STAFF'] },
              branches: { none: {} },
            },
            select: { id: true },
          });
          await tx.userBranch.createMany({
            data: staff.map((user) => ({
              userId: user.id,
              branchId: created.id,
              libraryId: actor.libraryId,
            })),
          });
        }
        return created;
      });
      return toBranch(branch);
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_NAME);
    }
  }

  async update(
    actor: AuthUser,
    id: string,
    data: UpdateBranchData,
  ): Promise<Branch> {
    const current = await this.access.require(actor, id, 'owner');
    const { openTime, closeTime, ...rest } = data;

    const open24Hours = data.open24Hours ?? current.open24Hours;
    let openMinute = openTime === undefined ? current.openMinute : openTime;
    let closeMinute = closeTime === undefined ? current.closeMinute : closeTime;
    if (open24Hours) {
      openMinute = null;
      closeMinute = null;
    } else if ((openMinute === null) !== (closeMinute === null)) {
      throw new BadRequestException(
        'Give both opening and closing time, or neither',
      );
    }

    try {
      const branch = await this.prisma.branch.update({
        where: { id },
        data: { ...rest, openMinute, closeMinute },
      });
      return toBranch(branch);
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_NAME);
    }
  }

  async listHolidays(actor: AuthUser, branchId: string): Promise<Holiday[]> {
    await this.access.require(actor, branchId, 'view');
    const holidays = await this.prisma.holiday.findMany({
      where: { branchId },
      orderBy: { date: 'asc' },
    });
    return holidays.map(toHoliday);
  }

  async addHoliday(
    actor: AuthUser,
    branchId: string,
    data: { date: string; name: string },
  ): Promise<Holiday> {
    await this.access.require(actor, branchId, 'layout');
    try {
      const holiday = await this.prisma.holiday.create({
        data: {
          libraryId: actor.libraryId,
          branchId,
          date: toDbDate(data.date),
          name: data.name,
        },
      });
      return toHoliday(holiday);
    } catch (error) {
      rethrowUniqueViolation(error, 'This date is already a holiday');
    }
  }

  async removeHoliday(actor: AuthUser, id: string): Promise<void> {
    const holiday = await this.prisma.holiday.findFirst({
      where: { id, libraryId: actor.libraryId },
    });
    if (!holiday) throw new NotFoundException('Holiday not found');
    await this.access.require(actor, holiday.branchId, 'layout');
    await this.prisma.holiday.delete({ where: { id } });
  }
}
