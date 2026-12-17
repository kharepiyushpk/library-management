import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '@libms/shared';
import type { Env } from '../../config/env.js';

/** Who runs the platform (not a library): logins listed in PLATFORM_ADMIN_EMAILS. */
@Injectable()
export class PlatformAdmins {
  private readonly emails: ReadonlySet<string>;

  constructor(config: ConfigService<Env, true>) {
    this.emails = new Set(config.get('PLATFORM_ADMIN_EMAILS', { infer: true }));
  }

  is(user: Pick<AuthUser, 'email'>): boolean {
    return Boolean(user.email && this.emails.has(user.email.toLowerCase()));
  }
}

/** Only platform admins may call the route (after the global authentication guard). */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly admins: PlatformAdmins) {}

  canActivate(context: ExecutionContext): boolean {
    const user = context
      .switchToHttp()
      .getRequest<{ user?: AuthUser | null }>().user;
    if (!user) throw new UnauthorizedException();
    if (!this.admins.is(user))
      throw new ForbiddenException('Only the platform admin can do this');
    return true;
  }
}
