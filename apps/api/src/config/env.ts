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
    /**
     * The job queue (BullMQ) keeps its tables in the "bullmq" schema of this database. It holds a
     * LISTEN connection, so on Neon use the direct URL, not the "-pooler" one. Default: DATABASE_URL.
     */
    QUEUE_DATABASE_URL: z.preprocess(blankToUndefined, z.url().optional()),
    /**
     * The role every API query runs as (SET ROLE): it has no BYPASSRLS, so row-level security holds
     * even though the login owns the tables. Created by the migrations. Empty: queries run as the
     * login itself (only as a way out if a host refuses the role).
     */
    DATABASE_APP_ROLE: z
      .string()
      .regex(
        /^([a-z_][a-z0-9_]*)?$/,
        'DATABASE_APP_ROLE must be a plain role name',
      )
      .default('libms_app'),
    /**
     * Logins (by email, comma separated) that may open the platform admin pages: every library,
     * its counts, and suspend / activate. Empty: nobody.
     */
    PLATFORM_ADMIN_EMAILS: z.preprocess(
      (value) => (typeof value === 'string' ? value : ''),
      z
        .string()
        .transform((value) =>
          value
            .split(',')
            .map((email) => email.trim().toLowerCase())
            .filter(Boolean),
        )
        .pipe(
          z.array(
            z.email('PLATFORM_ADMIN_EMAILS must be emails, comma separated'),
          ),
        ),
    ),
    /** live: WhatsApp Cloud API. log: write messages to the log only (development). memory: tests. */
    MESSAGING_DRIVER: z.preprocess(
      blankToUndefined,
      z.enum(['live', 'log', 'memory']).default('log'),
    ),
    /** WhatsApp Cloud API (Meta): a permanent system-user token and the sender's phone number id. */
    WHATSAPP_TOKEN: optionalString,
    WHATSAPP_PHONE_NUMBER_ID: optionalString,
    WHATSAPP_API_VERSION: z.preprocess(
      blankToUndefined,
      z
        .string()
        .regex(/^v\d+\.\d+$/, 'Use a Graph API version like v27.0')
        .default('v27.0'),
    ),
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
  )
  .refine(
    (env) =>
      env.MESSAGING_DRIVER !== 'live' ||
      Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID),
    {
      message:
        'MESSAGING_DRIVER=live needs WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID',
      path: ['MESSAGING_DRIVER'],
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
