import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { AuthUser, Role } from '@libms/shared';
import { RolesGuard } from '../../apps/api/src/common/guards/roles.guard.js';

function guardFor(required: Role[] | undefined, role: Role | null) {
  const reflector = { getAllAndOverride: () => required } as unknown as Reflector;
  const user = role
    ? ({ id: 'u1', libraryId: 'l1', name: 'x', email: null, phone: null, role } as AuthUser)
    : null;
  const context = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
  return () => new RolesGuard(reflector).canActivate(context);
}

describe('Sprint 1 · RolesGuard', () => {
  it('allows when the route names no roles', () => {
    expect(guardFor(undefined, 'STAFF')()).toBe(true);
  });

  it('allows a listed role', () => {
    expect(guardFor(['OWNER', 'MANAGER'], 'MANAGER')()).toBe(true);
  });

  it('refuses other roles with 403', () => {
    expect(guardFor(['OWNER', 'MANAGER'], 'STAFF')).toThrow(ForbiddenException);
  });

  it('refuses a request without a user with 401', () => {
    expect(guardFor(['OWNER'], null)).toThrow(UnauthorizedException);
  });
});
