import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  addSeatSchema,
  createFloorSchema,
  fillFloorSchema,
  removeSeatsSchema,
  updateFloorSchema,
  updateSeatsSchema,
  type AuthUser,
  type Floor,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { FloorsService } from './floors.service.js';

/** Everyone at the branch can see the floors; the owner and the branch's managers change them. */
@Controller()
@Roles('OWNER', 'MANAGER', 'STAFF')
export class FloorsController {
  constructor(private readonly floors: FloorsService) {}

  @Get('branches/:branchId/floors')
  list(
    @CurrentUser() user: AuthUser,
    @Param('branchId', { schema: idParam }) branchId: string,
  ): Promise<Floor[]> {
    return this.floors.list(user, branchId);
  }

  @Post('branches/:branchId/floors')
  create(
    @CurrentUser() user: AuthUser,
    @Param('branchId', { schema: idParam }) branchId: string,
    @Body({ schema: createFloorSchema })
    body: z.output<typeof createFloorSchema>,
  ): Promise<Floor> {
    return this.floors.create(user, branchId, body);
  }

  @Patch('floors/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateFloorSchema })
    body: z.output<typeof updateFloorSchema>,
  ): Promise<Floor> {
    return this.floors.update(user, id, body);
  }

  @Delete('floors/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<void> {
    await this.floors.remove(user, id);
  }

  @Post('floors/:id/fill')
  fill(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: fillFloorSchema }) body: z.output<typeof fillFloorSchema>,
  ): Promise<Floor> {
    return this.floors.fill(user, id, body);
  }

  @Post('floors/:id/seats')
  addSeat(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: addSeatSchema }) body: z.output<typeof addSeatSchema>,
  ): Promise<Floor> {
    return this.floors.addSeat(user, id, body);
  }

  @Patch('floors/:id/seats')
  updateSeats(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateSeatsSchema })
    body: z.output<typeof updateSeatsSchema>,
  ): Promise<Floor> {
    return this.floors.updateSeats(user, id, body);
  }

  @Post('floors/:id/seats/remove')
  @HttpCode(HttpStatus.OK)
  removeSeats(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: removeSeatsSchema })
    body: z.output<typeof removeSeatsSchema>,
  ): Promise<Floor> {
    return this.floors.removeSeats(user, id, body.seatIds);
  }
}
