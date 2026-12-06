import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  nextSeatLabel,
  planSeatGrid,
  type AuthUser,
  type Floor,
  type SeatStatus,
  type SeatType,
} from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { rethrowUniqueViolation } from '../../common/utils/prisma-errors.js';
import type {
  Floor as FloorRow,
  Prisma,
} from '../../generated/prisma/client.js';
import { BranchAccess } from '../branches/branch-access.service.js';
import { toFloor } from './floor-mapper.js';

export interface FillOptions {
  seatPrefix: string;
  startNumber: number;
  seatType: SeatType;
  hasAc: boolean;
}

export interface CreateFloorData extends FillOptions {
  name: string;
  rows: number;
  cols: number;
  fillSeats: boolean;
}

export interface UpdateFloorData {
  name?: string;
  rows?: number;
  cols?: number;
  sortOrder?: number;
}

export interface AddSeatData {
  row: number;
  col: number;
  label?: string;
  type: SeatType;
  hasAc: boolean;
  hasLocker: boolean;
}

export interface UpdateSeatsData {
  seatIds: string[];
  label?: string;
  type?: SeatType;
  hasAc?: boolean;
  hasLocker?: boolean;
  status?: SeatStatus;
}

const DUPLICATE_FLOOR = 'A floor with this name already exists in this branch';
const SEATS_IN_ORDER = {
  seats: { orderBy: [{ row: 'asc' }, { col: 'asc' }] },
} satisfies Prisma.FloorInclude;

/** Floors (halls, rooms) of a branch and the seats on their grids. */
@Injectable()
export class FloorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BranchAccess,
  ) {}

  async list(actor: AuthUser, branchId: string): Promise<Floor[]> {
    await this.access.require(actor, branchId, 'view');
    const floors = await this.prisma.floor.findMany({
      where: { branchId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: SEATS_IN_ORDER,
    });
    return floors.map(toFloor);
  }

  /** Creates the floor and, unless told not to, a numbered seat in every cell of its grid. */
  async create(
    actor: AuthUser,
    branchId: string,
    data: CreateFloorData,
  ): Promise<Floor> {
    await this.access.require(actor, branchId, 'layout');
    try {
      const floorId = await this.prisma.$transaction(async (tx) => {
        const floor = await tx.floor.create({
          data: {
            libraryId: actor.libraryId,
            branchId,
            name: data.name,
            rows: data.rows,
            cols: data.cols,
            sortOrder: await tx.floor.count({ where: { branchId } }),
          },
        });
        if (data.fillSeats) {
          const planned = planSeatGrid({
            rows: data.rows,
            cols: data.cols,
            prefix: data.seatPrefix,
            startNumber: data.startNumber,
          });
          await tx.seat.createMany({
            data: planned.map((seat) => this.seatRow(floor, seat, data)),
          });
        }
        return floor.id;
      });
      return this.load(floorId);
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_FLOOR);
    }
  }

  /** Renames or resizes. A floor cannot shrink past the seats on it. */
  async update(
    actor: AuthUser,
    floorId: string,
    data: UpdateFloorData,
  ): Promise<Floor> {
    const floor = await this.findFloor(actor, floorId);
    if (data.rows !== undefined || data.cols !== undefined) {
      const edge = await this.prisma.seat.aggregate({
        where: { floorId },
        _max: { row: true, col: true },
      });
      if (
        (data.rows ?? floor.rows) <= (edge._max.row ?? -1) ||
        (data.cols ?? floor.cols) <= (edge._max.col ?? -1)
      ) {
        throw new ConflictException(
          'Seats sit outside the new size. Remove them first.',
        );
      }
    }
    try {
      await this.prisma.floor.update({ where: { id: floorId }, data });
    } catch (error) {
      rethrowUniqueViolation(error, DUPLICATE_FLOOR);
    }
    return this.load(floorId);
  }

  async remove(actor: AuthUser, floorId: string): Promise<void> {
    await this.findFloor(actor, floorId);
    await this.assertNoBookings(
      { seat: { floorId } },
      'Seats on this floor have booking history. Mark them under repair instead.',
    );
    await this.prisma.floor.delete({ where: { id: floorId } });
  }

  /** Puts a seat in every empty cell, numbering on after the highest seat number already there. */
  async fill(
    actor: AuthUser,
    floorId: string,
    options: Omit<FillOptions, 'startNumber'> & { startNumber?: number },
  ): Promise<Floor> {
    const floor = await this.findFloor(actor, floorId);
    const existing = await this.prisma.seat.findMany({
      where: { floorId },
      select: { row: true, col: true, label: true },
    });
    const usedLabels = existing.map((seat) => seat.label);
    const startNumber =
      options.startNumber ??
      Number(
        nextSeatLabel(usedLabels, options.seatPrefix).slice(
          options.seatPrefix.length,
        ),
      );
    const planned = planSeatGrid({
      rows: floor.rows,
      cols: floor.cols,
      prefix: options.seatPrefix,
      startNumber,
      taken: existing,
      usedLabels,
    });
    await this.prisma.seat.createMany({
      data: planned.map((seat) => this.seatRow(floor, seat, options)),
    });
    return this.load(floorId);
  }

  async addSeat(
    actor: AuthUser,
    floorId: string,
    data: AddSeatData,
  ): Promise<Floor> {
    const floor = await this.findFloor(actor, floorId);
    if (data.row >= floor.rows || data.col >= floor.cols) {
      throw new BadRequestException('That position is outside the floor');
    }
    const label =
      data.label ??
      nextSeatLabel(
        (
          await this.prisma.seat.findMany({
            where: { floorId },
            select: { label: true },
          })
        ).map((s) => s.label),
      );
    try {
      await this.prisma.seat.create({
        data: {
          libraryId: floor.libraryId,
          branchId: floor.branchId,
          floorId,
          label,
          row: data.row,
          col: data.col,
          type: data.type,
          hasAc: data.hasAc,
          hasLocker: data.hasLocker,
        },
      });
    } catch (error) {
      rethrowUniqueViolation(
        error,
        'That seat number or position is already used on this floor',
      );
    }
    return this.load(floorId);
  }

  async updateSeats(
    actor: AuthUser,
    floorId: string,
    data: UpdateSeatsData,
  ): Promise<Floor> {
    await this.findFloor(actor, floorId);
    await this.assertSeatsOnFloor(floorId, data.seatIds);
    const { seatIds, ...changes } = data;
    try {
      await this.prisma.seat.updateMany({
        where: { id: { in: seatIds }, floorId },
        data: changes,
      });
    } catch (error) {
      rethrowUniqueViolation(
        error,
        'That seat number is already used on this floor',
      );
    }
    return this.load(floorId);
  }

  /** Bookings keep their seat for history (and fees), so seats with any booking stay. */
  private async assertNoBookings(
    where: Prisma.BookingWhereInput,
    message: string,
  ): Promise<void> {
    if (await this.prisma.booking.count({ where, take: 1 }))
      throw new ConflictException(message);
  }

  async removeSeats(
    actor: AuthUser,
    floorId: string,
    seatIds: string[],
  ): Promise<Floor> {
    await this.findFloor(actor, floorId);
    await this.assertSeatsOnFloor(floorId, seatIds);
    await this.assertNoBookings(
      { seatId: { in: seatIds } },
      'This seat has booking history, so it cannot be removed. Mark it under repair instead.',
    );
    await this.prisma.seat.deleteMany({
      where: { id: { in: seatIds }, floorId },
    });
    return this.load(floorId);
  }

  /** The floor, if it is in the caller's library and the caller may change its branch's layout. */
  private async findFloor(actor: AuthUser, floorId: string): Promise<FloorRow> {
    const floor = await this.prisma.floor.findFirst({
      where: { id: floorId, libraryId: actor.libraryId },
    });
    if (!floor) throw new NotFoundException('Floor not found');
    await this.access.require(actor, floor.branchId, 'layout');
    return floor;
  }

  private async assertSeatsOnFloor(
    floorId: string,
    seatIds: string[],
  ): Promise<void> {
    const found = await this.prisma.seat.count({
      where: { id: { in: seatIds }, floorId },
    });
    if (found !== seatIds.length)
      throw new NotFoundException('Some seats are not on this floor');
  }

  private seatRow(
    floor: FloorRow,
    seat: { row: number; col: number; label: string },
    options: Pick<FillOptions, 'seatType' | 'hasAc'>,
  ) {
    return {
      libraryId: floor.libraryId,
      branchId: floor.branchId,
      floorId: floor.id,
      label: seat.label,
      row: seat.row,
      col: seat.col,
      type: options.seatType,
      hasAc: options.hasAc,
    };
  }

  private async load(floorId: string): Promise<Floor> {
    const floor = await this.prisma.floor.findUniqueOrThrow({
      where: { id: floorId },
      include: SEATS_IN_ORDER,
    });
    return toFloor(floor);
  }
}
