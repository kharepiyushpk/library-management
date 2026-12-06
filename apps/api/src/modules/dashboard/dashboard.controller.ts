import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  dashboardQuerySchema,
  type AuthUser,
  type Dashboard,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
@Roles('OWNER', 'MANAGER', 'STAFF')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  get(
    @CurrentUser() user: AuthUser,
    @Query({ schema: dashboardQuerySchema })
    query: z.output<typeof dashboardQuerySchema>,
  ): Promise<Dashboard> {
    return this.dashboard.get(user, query.branchId);
  }
}
