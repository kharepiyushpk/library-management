import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import type { AssignableStaffRole, AuthUser, StaffMember } from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { rethrowUniqueViolation } from '../../common/utils/prisma-errors.js';
import type { User } from '../../generated/prisma/client.js';
import { toStaffMember } from '../auth/user-mapper.js';

export interface CreateStaffData {
  name: string;
  email?: string;
  phone?: string;
  role: AssignableStaffRole;
  password: string;
  branchIds?: string[];
}

export interface UpdateStaffData {
  name?: string;
  role?: AssignableStaffRole;
  isActive?: boolean;
}

const STAFF_ROLES = ['OWNER', 'MANAGER', 'STAFF'] as const;
const WITH_BRANCHES = { branches: { select: { branchId: true } } } as const;

/**
 * Staff logins of the caller's own library. Every query is scoped by the caller's libraryId,
 * so one library can never read or change another library's users.
 */
@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async list(actor: AuthUser): Promise<StaffMember[]> {
    const users = await this.prisma.user.findMany({
      where: { libraryId: actor.libraryId, role: { in: [...STAFF_ROLES] } },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
      include: WITH_BRANCHES,
    });
    return users.map(toStaffMember);
  }

  async create(actor: AuthUser, data: CreateStaffData): Promise<StaffMember> {
    this.assertCanAssign(actor, data.role);
    const branchIds = await this.branchesForNewLogin(actor, data.branchIds);
    try {
      const user = await this.prisma.user.create({
        data: {
          libraryId: actor.libraryId,
          name: data.name,
          email: data.email ?? null,
          phone: data.phone ?? null,
          role: data.role,
          passwordHash: await this.passwords.hash(data.password),
          branches: {
            create: branchIds.map((branchId) => ({
              branchId,
              libraryId: actor.libraryId,
            })),
          },
        },
        include: WITH_BRANCHES,
      });
      return toStaffMember(user);
    } catch (error) {
      rethrowUniqueViolation(error);
    }
  }

  async update(
    actor: AuthUser,
    id: string,
    data: UpdateStaffData,
  ): Promise<StaffMember> {
    const target = await this.findManageable(actor, id);
    if (data.role) this.assertCanAssign(actor, data.role);
    const user = await this.prisma.user.update({
      where: { id: target.id },
      data,
      include: WITH_BRANCHES,
    });
    if (data.isActive === false) await this.tokens.revokeAll(target.id);
    return toStaffMember(user);
  }

  async resetPassword(
    actor: AuthUser,
    id: string,
    newPassword: string,
  ): Promise<void> {
    const target = await this.findManageable(actor, id);
    await this.prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: await this.passwords.hash(newPassword) },
    });
    await this.tokens.revokeAll(target.id);
  }

  /** Owner only: replaces the branches a manager or staff member works at. */
  async setBranches(
    actor: AuthUser,
    id: string,
    branchIds: string[],
  ): Promise<StaffMember> {
    const target = await this.findManageable(actor, id);
    await this.assertBranchesOfLibrary(actor, branchIds);
    const user = await this.prisma.$transaction(async (tx) => {
      await tx.userBranch.deleteMany({ where: { userId: target.id } });
      await tx.userBranch.createMany({
        data: branchIds.map((branchId) => ({
          userId: target.id,
          branchId,
          libraryId: actor.libraryId,
        })),
      });
      return tx.user.findUniqueOrThrow({
        where: { id: target.id },
        include: WITH_BRANCHES,
      });
    });
    return toStaffMember(user);
  }

  /**
   * Branches for a new login. Given: they must be the library's, and a manager can only give their own.
   * Left out: a manager's own branches, or the owner's only branch when the library has exactly one.
   */
  private async branchesForNewLogin(
    actor: AuthUser,
    requested?: string[],
  ): Promise<string[]> {
    const ownBranches =
      actor.role === 'MANAGER'
        ? (
            await this.prisma.userBranch.findMany({
              where: { userId: actor.id },
              select: { branchId: true },
            })
          ).map((link) => link.branchId)
        : null;

    if (requested === undefined) {
      if (ownBranches) return ownBranches;
      const branches = await this.prisma.branch.findMany({
        where: { libraryId: actor.libraryId },
        select: { id: true },
        take: 2,
      });
      return branches.length === 1 ? [branches[0]!.id] : [];
    }

    const ids = [...new Set(requested)];
    await this.assertBranchesOfLibrary(actor, ids);
    if (ownBranches && ids.some((id) => !ownBranches.includes(id))) {
      throw new ForbiddenException(
        'Managers can only add logins to their own branches',
      );
    }
    return ids;
  }

  private async assertBranchesOfLibrary(
    actor: AuthUser,
    branchIds: string[],
  ): Promise<void> {
    if (branchIds.length === 0) return;
    const found = await this.prisma.branch.count({
      where: { id: { in: branchIds }, libraryId: actor.libraryId },
    });
    if (found !== branchIds.length)
      throw new BadRequestException('Unknown branch');
  }

  /** A staff user of the actor's library that the actor is allowed to manage, or 404/403. */
  private async findManageable(actor: AuthUser, id: string): Promise<User> {
    const target = await this.prisma.user.findFirst({
      where: { id, libraryId: actor.libraryId, role: { in: [...STAFF_ROLES] } },
    });
    if (!target) throw new NotFoundException('Staff member not found');
    if (target.id === actor.id) {
      throw new ForbiddenException(
        'Use your account settings to change your own login',
      );
    }
    if (target.role === 'OWNER')
      throw new ForbiddenException('The owner login cannot be changed here');
    if (actor.role === 'MANAGER' && target.role !== 'STAFF') {
      throw new ForbiddenException('Managers can only manage staff logins');
    }
    return target;
  }

  private assertCanAssign(actor: AuthUser, role: AssignableStaffRole): void {
    if (actor.role === 'MANAGER' && role !== 'STAFF') {
      throw new ForbiddenException('Managers can only add staff logins');
    }
  }
}
