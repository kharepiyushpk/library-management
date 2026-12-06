import type { Floor as FloorDto, Seat as SeatDto } from '@libms/shared';
import type { Floor, Seat } from '../../generated/prisma/client.js';

export function toSeat(seat: Seat): SeatDto {
  return {
    id: seat.id,
    floorId: seat.floorId,
    label: seat.label,
    row: seat.row,
    col: seat.col,
    type: seat.type,
    hasAc: seat.hasAc,
    hasLocker: seat.hasLocker,
    status: seat.status,
  };
}

export function toFloor(floor: Floor & { seats: Seat[] }): FloorDto {
  return {
    id: floor.id,
    branchId: floor.branchId,
    name: floor.name,
    rows: floor.rows,
    cols: floor.cols,
    sortOrder: floor.sortOrder,
    seats: floor.seats.map(toSeat),
  };
}
