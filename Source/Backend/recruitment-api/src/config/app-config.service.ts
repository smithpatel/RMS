import { Injectable } from '@nestjs/common';

import type { Env } from './env.validation';

/**
 * Typed, immutable view over the validated environment.
 *
 * Nothing in the application reads process.env directly - everything goes
 * through this service, so the zod schema in env.validation.ts is the only
 * place configuration can enter the process.
 */
@Injectable()
export class AppConfigService {
  constructor(private readonly env: Env) {}

  // -- runtime --------------------------------------------------------------
  get appName(): string {
    return this.env.APP_NAME;
  }

  get appEnv(): Env['APP_ENV'] {
    return this.env.APP_ENV;
  }

  get isProduction(): boolean {
    return this.env.APP_ENV === 'prod';
  }

  get port(): number {
    return this.env.API_PORT;
  }

  get globalPrefix(): string {
    return this.env.API_GLOBAL_PREFIX;
  }

  get defaultApiVersion(): string {
    return this.env.API_DEFAULT_VERSION;
  }

  get logLevel(): string {
    return this.env.LOG_LEVEL;
  }

  get corsOrigins(): string[] {
    return this.env.CORS_ALLOWED_ORIGINS;
  }

  get bodyLimitBytes(): number {
    return this.env.REQUEST_BODY_LIMIT_BYTES;
  }

  get correlationIdHeader(): string {
    return this.env.CORRELATION_ID_HEADER;
  }

  /** Swagger is force-disabled in production regardless of the flag. */
  get swaggerEnabled(): boolean {
    return this.env.SWAGGER_ENABLED && !this.isProduction;
  }

  get swaggerPath(): string {
    return this.env.SWAGGER_PATH;
  }

  // -- database -------------------------------------------------------------
  get databaseUrl(): string {
    return this.env.DATABASE_URL;
  }

  get platformDatabaseUrl(): string {
    return this.env.PLATFORM_DATABASE_URL;
  }

  get statementTimeoutMs(): number {
    return this.env.DB_STATEMENT_TIMEOUT_MS;
  }

  // -- aws ------------------------------------------------------------------
  get awsRegion(): string {
    return this.env.AWS_REGION;
  }

  get useLocalAdapters(): boolean {
    return this.env.AWS_ADAPTER_MODE === 'local';
  }

  get awsEndpointUrl(): string | undefined {
    return this.env.AWS_ENDPOINT_URL || undefined;
  }

  // -- cognito --------------------------------------------------------------
  get cognito() {
    return {
      userPoolId: this.env.COGNITO_USER_POOL_ID,
      clientId: this.env.COGNITO_CLIENT_ID,
      clientSecret: this.env.COGNITO_CLIENT_SECRET,
      issuer: this.env.COGNITO_ISSUER,
      jwksUri: this.env.COGNITO_JWKS_URI,
      domain: this.env.COGNITO_DOMAIN,
      expectedTokenUse: this.env.COGNITO_EXPECTED_TOKEN_USE,
      jwksCacheTtlMs: this.env.COGNITO_JWKS_CACHE_TTL_MS,
      clockToleranceSec: this.env.COGNITO_CLOCK_TOLERANCE_SEC,
    } as const;
  }

  // -- storage --------------------------------------------------------------
  get storage() {
    return {
      privateBucket: this.env.S3_BUCKET_PRIVATE,
      publicBucket: this.env.S3_BUCKET_PUBLIC_ASSETS,
      kmsKeyId: this.env.S3_KMS_KEY_ID,
      uploadTtlSec: this.env.S3_PRESIGN_UPLOAD_TTL_SEC,
      downloadTtlSec: this.env.S3_PRESIGN_DOWNLOAD_TTL_SEC,
      maxResumeBytes: this.env.MAX_RESUME_BYTES,
      maxDocumentBytes: this.env.MAX_DOCUMENT_BYTES,
      maxVideoBytes: this.env.MAX_VIDEO_ANSWER_BYTES,
      maxLogoBytes: this.env.MAX_LOGO_BYTES,
      cloudFrontDomain: this.env.CLOUDFRONT_MEDIA_DOMAIN,
      cloudFrontKeyPairId: this.env.CLOUDFRONT_KEY_PAIR_ID,
      cloudFrontPrivateKeySecretId: this.env.CLOUDFRONT_PRIVATE_KEY_SECRET_ID,
    } as const;
  }

  // -- email ----------------------------------------------------------------
  get email() {
    return {
      fromAddress: this.env.SES_FROM_ADDRESS,
      fromName: this.env.SES_FROM_NAME,
      replyTo: this.env.SES_REPLY_TO_ADDRESS || undefined,
      configurationSet: this.env.SES_CONFIGURATION_SET,
      sandboxAllowlist: this.env.EMAIL_SANDBOX_ALLOWLIST,
      smtpHost: this.env.SMTP_HOST,
      smtpPort: this.env.SMTP_PORT,
    } as const;
  }

  // -- interviews -----------------------------------------------------------
  get interview() {
    return {
      linkBaseUrl: this.env.INTERVIEW_LINK_BASE_URL,
      tokenTtlHours: this.env.INTERVIEW_TOKEN_TTL_HOURS,
      tokenBytes: this.env.INTERVIEW_TOKEN_BYTES,
      maxValidationAttempts: this.env.INTERVIEW_TOKEN_MAX_VALIDATION_ATTEMPTS,
      lockoutMinutes: this.env.INTERVIEW_TOKEN_LOCKOUT_MINUTES,
    } as const;
  }

  // -- billing --------------------------------------------------------------
  get stripe() {
    return {
      enabled: this.env.STRIPE_ENABLED,
      secretKey: this.env.STRIPE_SECRET_KEY,
      webhookSecret: this.env.STRIPE_WEBHOOK_SECRET,
      portalReturnUrl: this.env.STRIPE_PORTAL_RETURN_URL,
      checkoutSuccessUrl: this.env.STRIPE_CHECKOUT_SUCCESS_URL,
      checkoutCancelUrl: this.env.STRIPE_CHECKOUT_CANCEL_URL,
      pastDueGraceDays: this.env.SUBSCRIPTION_PAST_DUE_GRACE_DAYS,
    } as const;
  }

  // -- limits / workers -----------------------------------------------------
  get rateLimit() {
    return {
      windowSec: this.env.RATE_LIMIT_WINDOW_SEC,
      defaultMax: this.env.RATE_LIMIT_DEFAULT_MAX,
      authMax: this.env.RATE_LIMIT_AUTH_MAX,
      interviewTokenMax: this.env.RATE_LIMIT_INTERVIEW_TOKEN_MAX,
    } as const;
  }

  get outbox() {
    return {
      pollIntervalMs: this.env.OUTBOX_POLL_INTERVAL_MS,
      batchSize: this.env.OUTBOX_BATCH_SIZE,
      maxAttempts: this.env.OUTBOX_MAX_ATTEMPTS,
      enabled: this.env.WORKERS_ENABLED,
    } as const;
  }

  get piiHashSecret(): string {
    return this.env.PII_HASH_SECRET;
  }

  get sentryDsn(): string | undefined {
    return this.env.SENTRY_DSN;
  }
}
