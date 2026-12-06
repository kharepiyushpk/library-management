import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  messagesQuerySchema,
  messagingSettingsSchema,
  noticeSchema,
  type AuthUser,
  type MessagePage,
  type MessagesQueued,
  type MessagingSettings,
} from '@libms/shared';
import type { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { idParam } from '../../common/utils/ids.js';
import { MessagingService } from './messaging.service.js';

/**
 * Roles matrix: notices are for the owner and managers; anyone at the desk can send a fee reminder
 * for one invoice; the settings are the owner's.
 */
@Controller()
@Roles('OWNER', 'MANAGER')
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Get('messages')
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: messagesQuerySchema })
    query: z.output<typeof messagesQuerySchema>,
  ): Promise<MessagePage> {
    return this.messaging.list(user, query);
  }

  @Get('messages/settings')
  settings(@CurrentUser() user: AuthUser): Promise<MessagingSettings> {
    return this.messaging.settings(user.libraryId);
  }

  @Patch('messages/settings')
  @Roles('OWNER')
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body({ schema: messagingSettingsSchema })
    body: z.output<typeof messagingSettingsSchema>,
  ): Promise<MessagingSettings> {
    return this.messaging.updateSettings(user, body);
  }

  @Post('messages/notice')
  notice(
    @CurrentUser() user: AuthUser,
    @Body({ schema: noticeSchema }) body: z.output<typeof noticeSchema>,
  ): Promise<MessagesQueued> {
    return this.messaging.notice(user, body);
  }

  /** Today's reminders now, instead of waiting for the set hour (nothing is sent twice). */
  @Post('messages/reminders/run')
  @Roles('OWNER')
  @HttpCode(HttpStatus.OK)
  runReminders(@CurrentUser() user: AuthUser): Promise<MessagesQueued> {
    return this.messaging.runReminders(user.libraryId);
  }

  @Post('invoices/:id/remind')
  @Roles('OWNER', 'MANAGER', 'STAFF')
  remind(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: idParam }) id: string,
  ): Promise<MessagesQueued> {
    return this.messaging.remindInvoice(user, id);
  }
}
