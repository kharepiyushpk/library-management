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
  createBranchSchema,
  createHolidaySchema,
  updateBranchSchema,
  type AuthUser,
  type Branch,
  type BranchSummary,
  type Holiday,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { BranchesService } from './branches.service.js';

/** Who may do what is checked per branch in BranchAccess; students never reach these routes. */
@Controller()
@Roles('OWNER', 'MANAGER', 'STAFF')
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get('branches')
  list(@CurrentUser() user: AuthUser): Promise<BranchSummary[]> {
    return this.branches.list(user);
  }

  @Post('branches')
  @Roles('OWNER')
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createBranchSchema })
    body: z.output<typeof createBranchSchema>,
  ): Promise<Branch> {
    return this.branches.create(user, body);
  }

  @Get('branches/:id')
  get(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<BranchSummary> {
    return this.branches.get(user, id);
  }

  @Patch('branches/:id')
  @Roles('OWNER')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updateBranchSchema })
    body: z.output<typeof updateBranchSchema>,
  ): Promise<Branch> {
    return this.branches.update(user, id, body);
  }

  @Get('branches/:id/holidays')
  listHolidays(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<Holiday[]> {
    return this.branches.listHolidays(user, id);
  }

  @Post('branches/:id/holidays')
  addHoliday(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: createHolidaySchema })
    body: z.output<typeof createHolidaySchema>,
  ): Promise<Holiday> {
    return this.branches.addHoliday(user, id, body);
  }

  @Delete('holidays/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeHoliday(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<void> {
    await this.branches.removeHoliday(user, id);
  }
}
