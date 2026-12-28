import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

import { AppConfigService } from '../../config';
import { softDeleteExtension } from './soft-delete.extension';

/**
 * Two clients, two database roles, two very different privilege levels.
 *
 *   PrismaService          connects as rms_app      - fully tenant scoped by RLS.
 *   PlatformPrismaService  connects as rms_platform - cross-tenant, used only by
 *                          Super Admin operations and by identity resolution,
 *                          which must read cognito_identity_links before any
 *                          tenant context can exist.
 *
 * Neither role has BYPASSRLS. The platform role simply has its own explicitly
 * declared policies (see 010_create_rls_policies.sql), so every cross-tenant
 * read is a deliberate, reviewable grant rather than a blanket escape hatch.
 */

function baseClient(url: string, label: string): PrismaClient {
  const logger = new Logger(label);

  const client = new PrismaClient({
    datasources: { db: { url } },
    log: [
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  });

  // Prisma log payloads can contain query text; only the message is forwarded,
  // never the parameters.
  client.$on('warn' as never, (event: { message: string }) => logger.warn(event.message));
  client.$on('error' as never, (event: { message: string }) => logger.error(event.message));

  return client;
}

export function createApplicationClient(config: AppConfigService) {
  return baseClient(config.databaseUrl, 'Prisma(app)').$extends(softDeleteExtension);
}

export type ExtendedPrismaClient = ReturnType<typeof createApplicationClient>;

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  readonly client: ExtendedPrismaClient;

  constructor(config: AppConfigService) {
    this.client = createApplicationClient(config);
  }

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}

/**
 * Privileged client. Inject it ONLY in services that are explicitly part of the
 * platform execution path; the lint rule in .eslintrc.cjs flags any other use.
 */
@Injectable()
export class PlatformPrismaService implements OnModuleInit, OnModuleDestroy {
  readonly client: PrismaClient;

  constructor(config: AppConfigService) {
    this.client = baseClient(config.platformDatabaseUrl, 'Prisma(platform)');
  }

  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
