import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module.js';
import { BranchesModule } from '../branches/branches.module.js';
import { MessagingModule } from '../messaging/messaging.module.js';
import { FeesController } from './fees.controller.js';
import { FeesService } from './fees.service.js';

@Module({
  imports: [BranchesModule, ActivityModule, MessagingModule],
  controllers: [FeesController],
  providers: [FeesService],
  exports: [FeesService],
})
export class FeesModule {}
