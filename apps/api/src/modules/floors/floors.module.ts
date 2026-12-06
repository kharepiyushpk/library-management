import { Module } from '@nestjs/common';
import { BranchesModule } from '../branches/branches.module.js';
import { FloorsController } from './floors.controller.js';
import { FloorsService } from './floors.service.js';

@Module({
  imports: [BranchesModule],
  controllers: [FloorsController],
  providers: [FloorsService],
})
export class FloorsModule {}
