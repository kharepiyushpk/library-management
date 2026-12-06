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
  createShiftSchema,
  createShiftsSchema,
  updateShiftSchema,
  type AuthUser,
  type Shift,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { ShiftsService } from './shifts.service.js';

@Controller()
@Roles('OWNER', 'MANAGER', 'STAFF')
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get('branches/:branchId/shifts')
  list(
    @CurrentUser() user: AuthUser,
    @Param('branchId', { schema: idParam }) branchId: string,
  ): Promise<Shift[]> {
    return this.shifts.list(user, branchId);
  }

  @Post('branches/:branchId/shifts')
  async create(
    @CurrentUser() user: AuthUser,
    @Param('branchId', { schema: idParam }) branchId: string,
    @Body({ schema: createShiftSchema })
    body: z.output<typeof createShiftSchema>,
  ): Promise<Shift> {
    const [shift] = await this.shifts.create(user, branchId, [body]);
    return shift!;
  }

  @Post('branches/:branchId/shifts/bulk')
  createMany(
    @CurrentUser() user: AuthUser,
    @Param('branchId', { schema: idParam }) branchId: string,
    @Body({ schema: createShiftsSchema })
    body: z.output<typeof createShiftsSchema>,
  ): Promise<Shift[]> {
    return this.shifts.create(user, branchId, body.shifts);
  }

  @Patch('shifts/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateShiftSchema })
    body: z.output<typeof updateShiftSchema>,
  ): Promise<Shift> {
    return this.shifts.update(user, id, body);
  }

  @Delete('shifts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<void> {
    await this.shifts.remove(user, id);
  }
}
