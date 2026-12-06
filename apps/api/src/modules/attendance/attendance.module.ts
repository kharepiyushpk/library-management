import { Module } from '@nestjs/common';
import { BranchesModule } from '../branches/branches.module.js';
import { FeesModule } from '../fees/fees.module.js';
import { AttendanceController } from './attendance.controller.js';
import { AttendanceService } from './attendance.service.js';

@Module({
  imports: [BranchesModule, FeesModule],
  controllers: [AttendanceController],
  providers: [AttendanceService],
  exports: [AttendanceService],
})
export class AttendanceModule {}
