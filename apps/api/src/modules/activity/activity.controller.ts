import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  activityQuerySchema,
  type ActivityPage,
  type AuthUser,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ActivityService } from './activity.service.js';

@Controller('activity')
@Roles('OWNER', 'MANAGER')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: activityQuerySchema })
    query: z.output<typeof activityQuerySchema>,
  ): Promise<ActivityPage> {
    return this.activity.list(user, query);
  }
}
