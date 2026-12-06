import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import type { Role } from '@libms/shared';
import { RolesGuard } from '../guards/roles.guard.js';

export const ROLES_KEY = 'libms:roles';

/**
 * Only these roles may call the route. Runs after the global authentication guard
 * (route-level guards always run after global ones), so the user is known.
 */
export const Roles = (...roles: Role[]) =>
  applyDecorators(SetMetadata(ROLES_KEY, roles), UseGuards(RolesGuard));
