import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import type { AuthUser } from '@libms/shared';
import { CROSS_TENANT, runAsLibrary } from './tenant-context.js';

/**
 * Runs each route handler as the signed-in user's library (see tenant-context.ts). Guards run before
 * this, so the token check itself is not limited; the handler and all it awaits are.
 */
@Injectable()
export class TenantInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const crossTenant = this.reflector.getAllAndOverride<boolean>(
      CROSS_TENANT,
      [context.getHandler(), context.getClass()],
    );
    const user =
      context.getType() === 'http'
        ? context.switchToHttp().getRequest<{ user?: AuthUser }>().user
        : undefined;
    const libraryId = crossTenant ? undefined : user?.libraryId;
    // The handler starts when the result is subscribed to: subscribe inside the library's context.
    return new Observable((subscriber) =>
      runAsLibrary(libraryId, () => next.handle().subscribe(subscriber)),
    );
  }
}
