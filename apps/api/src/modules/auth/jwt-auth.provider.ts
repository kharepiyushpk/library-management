import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { AuthUser } from '@libms/shared';
import { PrismaService } from '../../database/prisma.service.js';
import { toAuthUser } from './user-mapper.js';

/**
 * Reads `Authorization: Bearer <access token>` and loads the user. Inactive users and users of a
 * suspended library are refused at once (not only at the next login).
 */
@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected async validate({ sub }: JwtClaims): Promise<AuthUser | null> {
    if (!sub) return null;
    const user = await this.prisma.user.findUnique({
      where: { id: sub },
      include: { library: { select: { status: true } } },
    });
    return user?.isActive && user.library.status !== 'SUSPENDED' ? toAuthUser(user) : null;
  }
}
