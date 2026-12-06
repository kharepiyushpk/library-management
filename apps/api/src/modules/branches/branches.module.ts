import { Module } from '@nestjs/common';
import { BranchAccess } from './branch-access.service.js';
import { BranchesController } from './branches.controller.js';
import { BranchesService } from './branches.service.js';

@Module({
  controllers: [BranchesController],
  providers: [BranchesService, BranchAccess],
  exports: [BranchAccess],
})
export class BranchesModule {}
