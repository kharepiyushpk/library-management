import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { z } from 'zod';
import {
  adminLibraryStatusSchema,
  type AdminLibrary,
  type AuthUser,
} from '@libms/shared';
import { PlatformAdminGuard } from '../../common/guards/platform-admin.guard.js';
import { CrossTenant } from '../../common/tenant/tenant-context.js';
import { idParam } from '../../common/utils/ids.js';
import { AdminService } from './admin.service.js';

/** Platform admin only (PLATFORM_ADMIN_EMAILS), whatever their role in their own library. */
@Controller('admin')
@UseGuards(PlatformAdminGuard)
@CrossTenant()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('libraries')
  libraries(): Promise<AdminLibrary[]> {
    return this.admin.libraries();
  }

  @Patch('libraries/:id')
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
    @Body({ schema: adminLibraryStatusSchema })
    body: z.output<typeof adminLibraryStatusSchema>,
  ): Promise<AdminLibrary> {
    return this.admin.setStatus(user, id, body.status);
  }
}
