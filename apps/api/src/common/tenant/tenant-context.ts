import { AsyncLocalStorage } from 'node:async_hooks';
import { SetMetadata } from '@nestjs/common';

/**
 * The library the current request acts for. Every database query made while it is set runs with
 * `app.library_id` set in Postgres, and the row-level security policies then hide and refuse rows
 * of any other library: a second guard behind the `libraryId` filter each query already has.
 *
 * Not set (public routes such as login, background jobs, the platform admin) means no filter.
 */
interface TenantStore {
  libraryId?: string;
}

const storage = new AsyncLocalStorage<TenantStore>();

/** The library id queries run for now, or '' for none. */
export function currentLibraryId(): string {
  return storage.getStore()?.libraryId ?? '';
}

/**
 * Runs `fn` (and everything it awaits) as the given library; '' or undefined = no library.
 * Prisma queries are lazy (they start when awaited), so a returned promise is started in here.
 */
export function runAsLibrary<T>(libraryId: string | undefined, fn: () => T): T {
  return storage.run({ libraryId: libraryId || undefined }, () => {
    const result: unknown = fn();
    if (isThenable(result)) {
      return new Promise((resolve, reject) =>
        result.then(resolve, reject),
      ) as T;
    }
    return result as T;
  });
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

export const CROSS_TENANT = 'libms:cross-tenant';

/** For the few routes that must read every library (platform admin): run without a library. */
export const CrossTenant = () => SetMetadata(CROSS_TENANT, true);
