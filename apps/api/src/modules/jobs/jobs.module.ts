import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AttendanceModule } from '../attendance/attendance.module.js';
import { MessagingModule } from '../messaging/messaging.module.js';
import { DAILY_QUEUE } from '../queue/queue.constants.js';
import { DailyProcessor } from './daily.processor.js';

@Module({
  imports: [
    BullModule.registerQueue({ name: DAILY_QUEUE }),
    MessagingModule,
    AttendanceModule,
  ],
  providers: [DailyProcessor],
})
export class JobsModule {}
