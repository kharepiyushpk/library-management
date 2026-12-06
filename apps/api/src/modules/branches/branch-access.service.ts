import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import type { Branch, Prisma } from '../../generated/prisma/client.js';

/**
 * What the caller wants to do with a branch (roles matrix in the requirements doc):
 * - view:   see its setup (anyone who works at the branch)
 * - layout: change floors, seats, shifts and holidays (owner, or a manager of that branch)
 * - owner:  change the branch itself and its plans and prices (owner only)
 */
export type BranchAccessLevel = 'view' | 'layout' | 'owner';

/** Owners reach every branch of their library; managers and staff only the branches they are assigned to. */
@Injectable()
export class BranchAccess {
  constructor(private readonly prisma: PrismaService) {}

  /** Prisma filter for the branches the caller can see. */
  visibleWhere(actor: AuthUser): Prisma.BranchWhereInput {
    return actor.role === 'OWNER'
      ? { libraryId: actor.libraryId }
      : { libraryId: actor.libraryId, users: { some: { userId: actor.id } } };
  }

  /** The branch, if it is in the caller's library and the caller may act on it at `level`; else 404/403. */
  async require(
    actor: AuthUser,
    branchId: string,
    level: BranchAccessLevel,
  ): Promise<Branch> {
    const branch = await this.prisma.branch.findFirst({
      where: { id: branchId, libraryId: actor.libraryId },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    if (actor.role === 'OWNER') return branch;

    if (level === 'owner')
      throw new ForbiddenException('Only the owner can do this');
    const assigned = await this.prisma.userBranch.findUnique({
      where: { userId_branchId: { userId: actor.id, branchId } },
    });
    if (!assigned)
      throw new ForbiddenException('You are not assigned to this branch');
    if (level === 'layout' && actor.role !== 'MANAGER') {
      throw new ForbiddenException(
        'Only the owner or a manager can change this',
      );
    }
    return branch;
  }
}
