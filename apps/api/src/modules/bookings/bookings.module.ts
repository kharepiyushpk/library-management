import { Module } from '@nestjs/common';
import { BranchesModule } from '../branches/branches.module.js';
import { FeesModule } from '../fees/fees.module.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';

@Module({
  imports: [BranchesModule, FeesModule],
  controllers: [BookingsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule {}
