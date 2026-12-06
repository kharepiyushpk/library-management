import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import type { Env } from '../../config/env.js';
import { ActivityModule } from '../activity/activity.module.js';
import { BranchesModule } from '../branches/branches.module.js';
import { MESSAGES_QUEUE } from '../queue/queue.constants.js';
import { MessagesProcessor } from './messages.processor.js';
import { MessagingController } from './messaging.controller.js';
import { MessagingService } from './messaging.service.js';
import {
  LogSender,
  MESSAGE_SENDER,
  MemorySender,
  WhatsAppCloudSender,
} from './senders.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: MESSAGES_QUEUE }),
    BranchesModule,
    ActivityModule,
  ],
  controllers: [MessagingController],
  providers: [
    MessagingService,
    MessagesProcessor,
    {
      provide: MESSAGE_SENDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        switch (config.get('MESSAGING_DRIVER', { infer: true })) {
          case 'live':
            return new WhatsAppCloudSender(
              config.get('WHATSAPP_TOKEN', { infer: true }) ?? '',
              config.get('WHATSAPP_PHONE_NUMBER_ID', { infer: true }) ?? '',
              config.get('WHATSAPP_API_VERSION', { infer: true }),
            );
          case 'memory':
            return new MemorySender();
          default:
            return new LogSender();
        }
      },
    },
  ],
  exports: [MessagingService],
})
export class MessagingModule {}
