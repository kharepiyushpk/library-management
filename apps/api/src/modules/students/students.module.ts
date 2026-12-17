import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { BranchesModule } from '../branches/branches.module.js';
import { FeesModule } from '../fees/fees.module.js';
import { MessagingModule } from '../messaging/messaging.module.js';
import { StudentImportController } from './student-import.controller.js';
import { StudentImportService } from './student-import.service.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';

@Module({
  imports: [BranchesModule, BookingsModule, FeesModule, MessagingModule],
  controllers: [StudentsController, StudentImportController],
  providers: [StudentsService, StudentImportService],
})
export class StudentsModule {}
