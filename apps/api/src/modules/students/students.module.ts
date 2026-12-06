import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { BranchesModule } from '../branches/branches.module.js';
import { StudentsController } from './students.controller.js';
import { StudentsService } from './students.service.js';

@Module({
  imports: [BranchesModule, BookingsModule],
  controllers: [StudentsController],
  providers: [StudentsService],
})
export class StudentsModule {}
