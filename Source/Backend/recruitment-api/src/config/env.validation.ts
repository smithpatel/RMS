import { z } from 'zod';

/**
 * Environment schema.
 *
 * The process refuses to start if anything here fails, so a misconfigured
 * deployment never reaches the point of serving a request with, for example, a
 * missing Cognito issuer or a wildcard CORS origin in production.
 */

const booleanish = z
  .union([z.boolean(), z.string()])
  .transform((value) =>
    typeof value === 'boolean' ? value : ['true', '1', 'yes', 'on'].includes(value.toLowerCase())
  );

const csv = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_NAME: z.string().default('rms-api'),
    APP_ENV: z.enum(['local', 'dev', 'test', 'prod']).default('local'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    API_GLOBAL_PREFIX: z.string().default('api'),
    API_DEFAULT_VERSION: z.string().default('1'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    CORS_ALLOWED_ORIGINS: csv,
    REQUEST_BODY_LIMIT_BYTES: z.coerce.number().int().positive().default(1_048_576),
    SWAGGER_ENABLED: booleanish.default(false),
    SWAGGER_PATH: z.string().default('docs'),
    CORRELATION_ID_HEADER: z.string().default('x-correlation-id'),

    DATABASE_URL: z.string().url(),
    PLATFORM_DATABASE_URL: z.string().url(),
    MIGRATION_DATABASE_URL: z.string().url().optional(),
    DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),

    AWS_REGION: z.string().default('ap-south-1'),
    AWS_ADAPTER_MODE: z.enum(['local', 'aws']).default('local'),
    AWS_ENDPOINT_URL: z.string().optional(),

    COGNITO_USER_POOL_ID: z.string().min(1),
    COGNITO_CLIENT_ID: z.string().min(1),
    COGNITO_CLIENT_SECRET: z.string().optional(),
    COGNITO_ISSUER: z.string().url(),
    COGNITO_JWKS_URI: z.string().url(),
    COGNITO_DOMAIN: z.string().optional(),
    COGNITO_EXPECTED_TOKEN_USE: z.enum(['access', 'id']).default('access'),
    COGNITO_JWKS_CACHE_TTL_MS: z.coerce.number().int().positive().default(600_000),
    COGNITO_CLOCK_TOLERANCE_SEC: z.coerce.number().int().min(0).max(60).default(5),

    S3_BUCKET_PRIVATE: z.string().min(1),
    S3_BUCKET_PUBLIC_ASSETS: z.string().min(1),
    S3_KMS_KEY_ID: z.string().optional(),
    S3_PRESIGN_UPLOAD_TTL_SEC: z.coerce.number().int().positive().max(3600).default(300),
    S3_PRESIGN_DOWNLOAD_TTL_SEC: z.coerce.number().int().positive().max(3600).default(120),
    MAX_RESUME_BYTES: z.coerce.number().int().positive().default(5_242_880),
    MAX_DOCUMENT_BYTES: z.coerce.number().int().positive().default(10_485_760),
    MAX_VIDEO_ANSWER_BYTES: z.coerce.number().int().positive().default(104_857_600),
    MAX_LOGO_BYTES: z.coerce.number().int().positive().default(1_048_576),

    CLOUDFRONT_MEDIA_DOMAIN: z.string().optional(),
    CLOUDFRONT_KEY_PAIR_ID: z.string().optional(),
    CLOUDFRONT_PRIVATE_KEY_SECRET_ID: z.string().optional(),

    SES_FROM_ADDRESS: z.string().email(),
    SES_FROM_NAME: z.string().default('Recruitment Platform'),
    SES_REPLY_TO_ADDRESS: z.string().email().optional().or(z.literal('')),
    SES_CONFIGURATION_SET: z.string().optional(),
    EMAIL_SANDBOX_ALLOWLIST: csv,
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().optional(),

    INTERVIEW_LINK_BASE_URL: z.string().url(),
    INTERVIEW_TOKEN_TTL_HOURS: z.coerce.number().int().min(1).max(720).default(72),
    INTERVIEW_TOKEN_BYTES: z.coerce.number().int().min(24).max(64).default(32),
    INTERVIEW_TOKEN_MAX_VALIDATION_ATTEMPTS: z.coerce.number().int().positive().default(10),
    INTERVIEW_TOKEN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),

    STRIPE_ENABLED: booleanish.default(false),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    STRIPE_PORTAL_RETURN_URL: z.string().url().optional(),
    STRIPE_CHECKOUT_SUCCESS_URL: z.string().url().optional(),
    STRIPE_CHECKOUT_CANCEL_URL: z.string().url().optional(),
    SUBSCRIPTION_PAST_DUE_GRACE_DAYS: z.coerce.number().int().min(0).max(90).default(7),

    RATE_LIMIT_WINDOW_SEC: z.coerce.number().int().positive().default(60),
    RATE_LIMIT_DEFAULT_MAX: z.coerce.number().int().positive().default(300),
    RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(10),
    RATE_LIMIT_INTERVIEW_TOKEN_MAX: z.coerce.number().int().positive().default(10),

    OUTBOX_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(5_000),
    OUTBOX_BATCH_SIZE: z.coerce.number().int().positive().max(500).default(25),
    OUTBOX_MAX_ATTEMPTS: z.coerce.number().int().positive().default(8),
    WORKERS_ENABLED: booleanish.default(true),

    PII_HASH_SECRET: z.string().min(16).default('local-development-pii-hash-secret'),
    SENTRY_DSN: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const isProd = env.APP_ENV === 'prod';

    if (isProd && env.AWS_ADAPTER_MODE !== 'aws') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AWS_ADAPTER_MODE'],
        message: 'Production must use the real AWS adapters. Local adapters are a development aid only.',
      });
    }

    if (isProd && env.CORS_ALLOWED_ORIGINS.some((origin) => origin === '*' || origin.startsWith('http://'))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ALLOWED_ORIGINS'],
        message: 'Production CORS origins must be an explicit https allowlist.',
      });
    }

    if (env.CORS_ALLOWED_ORIGINS.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ALLOWED_ORIGINS'],
        message: 'At least one allowed origin is required.',
      });
    }

    if (isProd && env.PII_HASH_SECRET === 'local-development-pii-hash-secret') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PII_HASH_SECRET'],
        message: 'PII_HASH_SECRET must come from Secrets Manager in production.',
      });
    }

    if (env.STRIPE_ENABLED) {
      if (!env.STRIPE_SECRET_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STRIPE_SECRET_KEY'],
          message: 'Required when STRIPE_ENABLED is true.',
        });
      }
      if (!env.STRIPE_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STRIPE_WEBHOOK_SECRET'],
          message: 'Required when STRIPE_ENABLED is true - webhook signatures must be verified.',
        });
      }
    }

    if (env.AWS_ADAPTER_MODE === 'local' && !env.SMTP_HOST) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SMTP_HOST'],
        message: 'Local adapter mode delivers mail over SMTP (mailpit). Set SMTP_HOST.',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }

  return result.data;
}
