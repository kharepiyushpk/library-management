import { z } from 'zod';

const duration = z
  .string()
  .regex(/^\d+(ms|s|m|h|d|w)$/, 'Use a duration like 15m, 30d');

const blankToUndefined = (value: unknown) => (value === '' ? undefined : value);
const optionalString = z.preprocess(blankToUndefined, z.string().optional());

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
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
      z
        .string()
        .min(32, 'INTERNAL_API_KEY must be at least 32 characters')
        .optional(),
    ),
    /**
     * Where student photos and ID proofs go. local: a folder (development only; Render's disk is
     * wiped on every deploy). s3: any S3-compatible bucket, e.g. Cloudflare R2. memory: tests.
     */
    STORAGE_DRIVER: z.preprocess(
      blankToUndefined,
      z.enum(['local', 's3', 'memory']).default('local'),
    ),
    STORAGE_LOCAL_ROOT: z.preprocess(
      blankToUndefined,
      z.string().default('uploads'),
    ),
    S3_BUCKET: optionalString,
    /** R2: auto. */
    S3_REGION: z.preprocess(blankToUndefined, z.string().default('auto')),
    /** R2: https://<account id>.r2.cloudflarestorage.com */
    S3_ENDPOINT: z.preprocess(blankToUndefined, z.url().optional()),
    S3_ACCESS_KEY_ID: optionalString,
    S3_SECRET_ACCESS_KEY: optionalString,
  })
  .refine(
    (env) =>
      env.STORAGE_DRIVER !== 's3' ||
      Boolean(
        env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY,
      ),
    {
      message:
        'STORAGE_DRIVER=s3 needs S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY',
      path: ['STORAGE_DRIVER'],
    },
  );

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
