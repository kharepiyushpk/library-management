import pg from 'pg';
import { currentLibraryId } from '../common/tenant/tenant-context.js';

const PREPARE =
  "SELECT set_config('role', $1, false), set_config('app.library_id', $2, false)";
const PREPARE_NO_ROLE = "SELECT set_config('app.library_id', $1, false)";

/** What a pooled connection was last set to (session settings survive between checkouts). */
const prepared = new WeakMap<pg.ClientBase, string>();

type QueryArgs = [unknown, ...unknown[]];

function queryText(config: unknown): string {
  if (typeof config === 'string') return config;
  if (config && typeof config === 'object' && 'text' in config)
    return String(config.text);
  return '';
}

/**
 * A pg pool whose connections always run as `role` (a role without BYPASSRLS, so row-level security
 * applies even when the login is the tables' owner or a superuser) and with `app.library_id` set to
 * the current request's library before each query.
 *
 * The settings are session-level and cached per connection, so a query costs an extra round trip
 * only when its connection was last used for another library. They are applied before the query
 * that needs them, which for a transaction is its BEGIN, so a rollback cannot normally undo them;
 * a ROLLBACK (or a failed setup) still forgets the cache, so the next query sets them again.
 */
export function createTenantPool(
  connectionString: string,
  role: string,
): pg.Pool {
  const pool = new pg.Pool({ connectionString });
  pool.on('connect', (client) => {
    const original = client.query.bind(client) as (
      ...args: unknown[]
    ) => unknown;
    const patched = (...args: QueryArgs): unknown => {
      // A rollback may undo settings made inside its transaction: forget them, and never put a
      // setup query in front of it (an aborted transaction refuses everything but the rollback).
      if (/^\s*rollback/i.test(queryText(args[0]))) {
        prepared.delete(client);
        return original(...args);
      }
      const libraryId = currentLibraryId();
      const key = `${role}|${libraryId}`;
      if (prepared.get(client) === key) return original(...args);

      const setup = (
        role
          ? original(PREPARE, [role, libraryId])
          : original(PREPARE_NO_ROLE, [libraryId])
      ) as Promise<unknown>;
      prepared.set(client, key);
      const last = args.at(-1);
      if (typeof last === 'function') {
        // Callback style (pg-pool's own pool.query): report a failed setup through the callback.
        setup.then(
          () => original(...args),
          (error: unknown) => {
            prepared.delete(client);
            (last as (error: unknown) => void)(error);
          },
        );
        return undefined;
      }
      return setup.then(
        () => original(...args),
        (error: unknown) => {
          prepared.delete(client);
          throw error;
        },
      );
    };
    (client as unknown as { query: typeof patched }).query = patched;
  });

  // pg-pool's own query() hands out the connection through callbacks that run in another request's
  // async context, so the library would be read from the wrong request. Awaiting the connection
  // here keeps this request's context for the query.
  const query = async (config: unknown, values?: unknown): Promise<unknown> => {
    const client = await pool.connect();
    try {
      const result = await (
        client.query as (c: unknown, v?: unknown) => Promise<unknown>
      )(config, values);
      client.release();
      return result;
    } catch (error) {
      // A database error (has a severity) leaves the connection usable; anything else drops it.
      const broken = !(error instanceof Error && 'severity' in error);
      client.release(broken ? (error as Error) : undefined);
      throw error;
    }
  };
  (pool as unknown as { query: typeof query }).query = query;
  return pool;
}
