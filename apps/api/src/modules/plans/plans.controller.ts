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
  createPlanSchema,
  updatePlanSchema,
  type AuthUser,
  type Plan,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { PlansService } from './plans.service.js';

@Controller()
@Roles('OWNER', 'MANAGER', 'STAFF')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get('branches/:branchId/plans')
  list(
    @CurrentUser() user: AuthUser,
    @Param('branchId', { schema: idParam }) branchId: string,
  ): Promise<Plan[]> {
    return this.plans.list(user, branchId);
  }

  @Post('branches/:branchId/plans')
  @Roles('OWNER')
  create(
    @CurrentUser() user: AuthUser,
    @Param('branchId', { schema: idParam }) branchId: string,
    @Body({ schema: createPlanSchema }) body: z.output<typeof createPlanSchema>,
  ): Promise<Plan> {
    return this.plans.create(user, branchId, body);
  }

  @Patch('plans/:id')
  @Roles('OWNER')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: updatePlanSchema }) body: z.output<typeof updatePlanSchema>,
  ): Promise<Plan> {
    return this.plans.update(user, id, body);
  }

  @Delete('plans/:id')
  @Roles('OWNER')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<void> {
    await this.plans.remove(user, id);
  }
}
