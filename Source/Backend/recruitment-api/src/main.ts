import 'reflect-metadata';

import { Logger, ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import { config as loadEnv } from 'dotenv';
import { raw } from 'express';
import helmet from 'helmet';
import { resolve } from 'node:path';

import { AppModule } from './app.module';
import { AppConfigService } from './config';
import { ValidationException } from './common/errors';

loadEnv({ path: resolve(__dirname, '../../../../.env') });

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true,
    // The global filter owns error responses; Nest's default one would leak shape.
    abortOnError: true,
  });

  const config = app.get(AppConfigService);

  // ---------------------------------------------------------------------------
  // Security headers
  // ---------------------------------------------------------------------------
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: config.isProduction ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
    })
  );
  app.use(compression());
  app.disable('x-powered-by');
  // Required so req.ip is the client address behind the ALB, which the audit
  // trail hashes. Trusting one hop only - never `true`.
  app.set('trust proxy', 1);

  // ---------------------------------------------------------------------------
  // CORS - explicit allowlist, never a wildcard
  // ---------------------------------------------------------------------------
  app.enableCors({
    origin: config.corsOrigins,
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Tenant-Id',
      'X-Interview-Token',
      'X-Correlation-Id',
      'Idempotency-Key',
    ],
    exposedHeaders: ['X-Correlation-Id'],
    maxAge: 600,
  });

  // ---------------------------------------------------------------------------
  // Routing and payload limits
  // ---------------------------------------------------------------------------
  app.setGlobalPrefix(config.globalPrefix, { exclude: [] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: config.defaultApiVersion });
  app.useBodyParser('json', { limit: config.bodyLimitBytes });
  app.useBodyParser('urlencoded', { limit: config.bodyLimitBytes, extended: true });
  app.use(raw({ type: ['video/webm', 'video/mp4', 'video/quicktime'], limit: config.storage.maxVideoBytes }));

  app.useGlobalPipes(
    new ValidationPipe({
      // whitelist + forbidNonWhitelisted is the mass-assignment defence: a
      // property that is not on the DTO is rejected rather than silently
      // dropped, so an attempt to set e.g. tenantId or isDeleted is visible.
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      validationError: { target: false, value: false },
      exceptionFactory: (errors) =>
        new ValidationException(
          errors.flatMap((error) =>
            Object.entries(error.constraints ?? {}).map(([code, message]) => ({
              field: error.property,
              message,
              code,
            }))
          )
        ),
    })
  );

  app.enableShutdownHooks();

  // ---------------------------------------------------------------------------
  // OpenAPI - never served in production
  // ---------------------------------------------------------------------------
  if (config.swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Recruitment Management System API')
        .setDescription(
          'Multi-tenant recruitment platform. Every endpoint is tenant scoped; salary fields are omitted when the caller lacks per-job permission.'
        )
        .setVersion('1.0')
        .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'cognito')
        .addApiKey({ type: 'apiKey', name: 'X-Interview-Token', in: 'header' }, 'interview-token')
        .build()
    );

    SwaggerModule.setup(config.swaggerPath, app, document, {
      swaggerOptions: { persistAuthorization: true },
    });
    logger.warn(`Swagger is enabled at /${config.swaggerPath} - this must never happen in production.`);
  }

  await app.listen(config.port, '0.0.0.0');
  logger.log(`${config.appName} listening on port ${config.port} (env=${config.appEnv})`);
}

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Failed to start the API:', error instanceof Error ? error.message : error);
  process.exit(1);
});
