import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser, Shift } from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { rethrowUniqueViolation } from '../../common/utils/prisma-errors.js';
import type { Shift as ShiftRow } from '../../generated/prisma/client.js';
import { BranchAccess } from '../branches/branch-access.service.js';
import { toShift } from './shift-mapper.js';

/** Times arrive already parsed to minutes from midnight. */
export interface CreateShiftData {
  name: string;
  startTime: number;
  endTime: number;
  sortOrder?: number;
}

export interface UpdateShiftData extends Partial<CreateShiftData> {
  isActive?: boolean;
}

const DUPLICATE_NAME = 'A shift with this name already exists in this branch';

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
  ) {}

  async list(actor: AuthUser, branchId: string): Promise<Shift[]> {
    await this.access.require(actor, branchId, 'view');
    const shifts = await this.prisma.shift.findMany({
      where: { branchId },
      orderBy: [{ sortOrder: 'asc' }, { startMinute: 'asc' }],
    });
    return shifts.map(toShift);
  }

  /** Adds one or more shifts at once (the setup wizard's presets), all or none. */
  async create(
    actor: AuthUser,
    branchId: string,
    shifts: CreateShiftData[],
  ): Promise<Shift[]> {
    await this.access.require(actor, branchId, 'layout');
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.shift.count({ where: { branchId } });
        const rows: ShiftRow[] = [];
        for (const [index, shift] of shifts.entries()) {
          rows.push(
            await tx.shift.create({
              data: {
                libraryId: actor.libraryId,
                branchId,
                name: shift.name,
                startMinute: shift.startTime,
                endMinute: shift.endTime,
                sortOrder: shift.sortOrder ?? existing + index,
              },
            }),
          );
        }
        return rows;
      });
      return created.map(toShift);
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_NAME);
    }
  }

  async update(
    actor: AuthUser,
    id: string,
    data: UpdateShiftData,
  ): Promise<Shift> {
    await this.findShift(actor, id);
    try {
      const shift = await this.prisma.shift.update({
        where: { id },
        data: {
          name: data.name,
          startMinute: data.startTime,
          endMinute: data.endTime,
          sortOrder: data.sortOrder,
          isActive: data.isActive,
        },
      });
      return toShift(shift);
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_NAME);
    }
  }

  /** A shift that plans use cannot be deleted; switch it off instead. */
  async remove(actor: AuthUser, id: string): Promise<void> {
    await this.findShift(actor, id);
    const plans = await this.prisma.plan.count({ where: { shiftId: id } });
    if (plans > 0) {
      throw new ConflictException(
        `${plans} plan${plans === 1 ? ' uses' : 's use'} this shift. Delete those plans or switch the shift off instead.`,
      );
    }
    if (await this.prisma.booking.count({ where: { shiftId: id }, take: 1 })) {
      throw new ConflictException(
        'Students have been booked in this shift. Switch it off instead of deleting it.',
      );
    }
    await this.prisma.shift.delete({ where: { id } });
  }

  private async findShift(actor: AuthUser, id: string): Promise<ShiftRow> {
    const shift = await this.prisma.shift.findFirst({
      where: { id, libraryId: actor.libraryId },
    });
    if (!shift) throw new NotFoundException('Shift not found');
    await this.access.require(actor, shift.branchId, 'layout');
    return shift;
  }
}
