import { z } from 'zod';

const duration = z.string().regex(/^\d+(ms|s|m|h|d|w)$/, 'Use a duration like 15m, 30d');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url(),
  WEB_ORIGIN: z.url().default('http://localhost:3000'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_ISSUER: z.string().default('libms-api'),
  ACCESS_TOKEN_TTL: duration.default('15m'),
  REFRESH_TOKEN_TTL: duration.default('30d'),
  REFRESH_TOKEN_ABSOLUTE_TTL: duration.default('90d'),
  AUTH_RATE_LIMIT: z.coerce.number().int().positive().default(10),
  /** Proxies in front of the API (Northflank load balancer = 1). 0 when called directly. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Shared with the web server; lets it pass the real user's IP for rate limiting. */
  INTERNAL_API_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(32, 'INTERNAL_API_KEY must be at least 32 characters').optional(),
  ),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
