import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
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
}

export interface UpdateStaffData {
  name?: string;
  role?: AssignableStaffRole;
  isActive?: boolean;
}

const STAFF_ROLES = ['OWNER', 'MANAGER', 'STAFF'] as const;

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
    });
    return users.map(toStaffMember);
  }

  async create(actor: AuthUser, data: CreateStaffData): Promise<StaffMember> {
    this.assertCanAssign(actor, data.role);
    try {
      const user = await this.prisma.user.create({
        data: {
          libraryId: actor.libraryId,
          name: data.name,
          email: data.email ?? null,
          phone: data.phone ?? null,
          role: data.role,
          passwordHash: await this.passwords.hash(data.password),
        },
      });
      return toStaffMember(user);
    } catch (error) {
      rethrowUniqueViolation(error);
    }
  }

  async update(actor: AuthUser, id: string, data: UpdateStaffData): Promise<StaffMember> {
    const target = await this.findManageable(actor, id);
    if (data.role) this.assertCanAssign(actor, data.role);
    const user = await this.prisma.user.update({ where: { id: target.id }, data });
    if (data.isActive === false) await this.tokens.revokeAll(target.id);
    return toStaffMember(user);
  }

  async resetPassword(actor: AuthUser, id: string, newPassword: string): Promise<void> {
    const target = await this.findManageable(actor, id);
    await this.prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: await this.passwords.hash(newPassword) },
    });
    await this.tokens.revokeAll(target.id);
  }

  /** A staff user of the actor's library that the actor is allowed to manage, or 404/403. */
  private async findManageable(actor: AuthUser, id: string): Promise<User> {
    const target = await this.prisma.user.findFirst({
      where: { id, libraryId: actor.libraryId, role: { in: [...STAFF_ROLES] } },
    });
    if (!target) throw new NotFoundException('Staff member not found');
    if (target.id === actor.id) {
      throw new ForbiddenException('Use your account settings to change your own login');
    }
    if (target.role === 'OWNER') throw new ForbiddenException('The owner login cannot be changed here');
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
