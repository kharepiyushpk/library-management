import type { ConfigService } from '@nestjs/config';
import { createPostgresBackend, type ConnectionOptions } from 'bullmq';
import type { Env } from '../../config/env.js';

/**
 * BullMQ on PostgreSQL: no Redis to run. Its tables live in the "bullmq" schema (Prisma only looks
 * at "public"), created and upgraded on connect (`migrate: true`, idempotent and advisory-locked).
 */
export function createQueueOptions(config: ConfigService<Env, true>) {
  const connection = {
    connectionString:
      config.get('QUEUE_DATABASE_URL', { infer: true }) ??
      config.get('DATABASE_URL', { infer: true }),
    schema: 'bullmq',
    migrate: true,
    max: 5,
  };
  return {
    // The Postgres backend takes a pg pool config; the option is typed for Redis.
    connection: connection as unknown as ConnectionOptions,
    backendFactory: createPostgresBackend,
    defaultJobOptions: { removeOnComplete: 1000, removeOnFail: 5000 },
  };
}
