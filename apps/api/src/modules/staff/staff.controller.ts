import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  createStaffSchema,
  resetStaffPasswordSchema,
  setStaffBranchesSchema,
  updateStaffSchema,
  type AuthUser,
  type StaffMember,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam as idSchema } from '../../common/utils/ids.js';
import { StaffService } from './staff.service.js';

@Controller('staff')
@Roles('OWNER', 'MANAGER')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<StaffMember[]> {
    return this.staff.list(user);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createStaffSchema })
    body: z.output<typeof createStaffSchema>,
  ): Promise<StaffMember> {
    return this.staff.create(user, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateStaffSchema })
    body: z.output<typeof updateStaffSchema>,
  ): Promise<StaffMember> {
    return this.staff.update(user, id, body);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: resetStaffPasswordSchema })
    body: z.output<typeof resetStaffPasswordSchema>,
  ): Promise<void> {
    await this.staff.resetPassword(user, id, body.newPassword);
  }

  @Patch(':id/branches')
  @Roles('OWNER')
  setBranches(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: setStaffBranchesSchema })
    body: z.output<typeof setStaffBranchesSchema>,
  ): Promise<StaffMember> {
    return this.staff.setBranches(user, id, body.branchIds);
  }
}
