import type { AuthUser, LibrarySummary, StaffMember } from '@libms/shared';
import type { Library, User } from '../../generated/prisma/client.js';

export function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    libraryId: user.libraryId,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
}

export function toStaffMember(user: User): StaffMember {
  return { ...toAuthUser(user), isActive: user.isActive, createdAt: user.createdAt.toISOString() };
}

export function toLibrarySummary(library: Library): LibrarySummary {
  return { id: library.id, name: library.name, status: library.status };
}
