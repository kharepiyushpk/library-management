import { Module } from '@nestjs/common';
import { BranchesModule } from '../branches/branches.module.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

@Module({
  imports: [BranchesModule],
  controllers: [PlansController],
  providers: [PlansService],
})
export class PlansModule {}
