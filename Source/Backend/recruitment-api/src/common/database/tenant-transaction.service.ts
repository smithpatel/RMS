import { Injectable, Logger } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@prisma/client';

import { AppConfigService } from '../../config';
import { TenantContextMissingException } from '../errors';
import { RequestContextService } from '../tenant/request-context.service';
import { PlatformPrismaService, PrismaService, type ExtendedPrismaClient } from './prisma.service';

/** The transaction-scoped client handed to callers. */
export type TenantTx = Omit<
  ExtendedPrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

export type PlatformTx = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$on' | '$transaction' | '$use' | '$extends'
>;

export interface TransactionOptions {
  /** Override the ambient tenant. Required for background jobs, which have no request scope. */
  tenantId?: string;
  isolationLevel?: Prisma.TransactionIsolationLevel;
  timeoutMs?: number;
  maxWaitMs?: number;
}

/**
 * The only supported way to touch tenant-owned data.
 *
 * Every call opens one transaction, binds the tenant with
 * `app.set_tenant_context()`, and runs the caller's work inside it. Because the
 * context is set with `set_config(..., is_local => true)` PostgreSQL discards it
 * at COMMIT or ROLLBACK, which is what makes a pooled connection safe to reuse:
 * the next checkout starts with no tenant and therefore sees nothing.
 *
 * The tenant id is always passed as a bind parameter. SQL is never built by
 * string concatenation anywhere in this file.
 */
@Injectable()
export class TenantTransactionService {
  private readonly logger = new Logger(TenantTransactionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly platformPrisma: PlatformPrismaService,
    private readonly context: RequestContextService,
    private readonly config: AppConfigService
  ) {}

  /**
   * Runs `work` inside a tenant-scoped transaction.
   *
   * Related business operations belong in ONE call so they commit or roll back
   * together - including the matching rms.outbox_events and rms.audit_logs rows.
   */
  async run<T>(work: (tx: TenantTx) => Promise<T>, options: TransactionOptions = {}): Promise<T> {
    const tenantId = options.tenantId ?? this.context.tenantId;

    if (!tenantId) {
      throw new TenantContextMissingException();
    }

    return this.prisma.client.$transaction(
      async (tx) => {
        await this.bindTenant(tx, tenantId);
        return work(tx as unknown as TenantTx);
      },
      {
        isolationLevel: options.isolationLevel ?? Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: options.timeoutMs ?? this.config.statementTimeoutMs,
        maxWait: options.maxWaitMs ?? 5_000,
      }
    );
  }

  /**
   * Background workers have no request scope, so they must name their tenant
   * explicitly. This is the documented entry point for the outbox dispatcher,
   * the interview expiry job and the retention sweeper.
   */
  async runForTenant<T>(
    tenantId: string,
    work: (tx: TenantTx) => Promise<T>,
    options: Omit<TransactionOptions, 'tenantId'> = {}
  ): Promise<T> {
    return this.run(work, { ...options, tenantId });
  }

  /**
   * Cross-tenant work on the privileged connection.
   *
   * Reserved for Super Admin operations and identity resolution. No tenant
   * context is set, so rms_platform's policies apply across tenants - which is
   * exactly why every call site must be reviewable.
   */
  async runAsPlatform<T>(
    work: (tx: PlatformTx) => Promise<T>,
    options: Omit<TransactionOptions, 'tenantId'> = {}
  ): Promise<T> {
    return this.platformPrisma.client.$transaction(
      async (tx) => work(tx as unknown as PlatformTx),
      {
        isolationLevel: options.isolationLevel ?? Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: options.timeoutMs ?? 30_000,
        maxWait: options.maxWaitMs ?? 5_000,
      }
    );
  }

  /**
   * Platform work that still wants to be pinned to a single tenant, for example
   * a Super Admin editing one company. Scoping the privileged connection means
   * a bug in the query cannot reach a second tenant.
   */
  async runAsPlatformForTenant<T>(
    tenantId: string,
    work: (tx: PlatformTx) => Promise<T>,
    options: Omit<TransactionOptions, 'tenantId'> = {}
  ): Promise<T> {
    return this.platformPrisma.client.$transaction(
      async (tx) => {
        await this.bindTenant(tx, tenantId);
        return work(tx as unknown as PlatformTx);
      },
      {
        isolationLevel: options.isolationLevel ?? Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: options.timeoutMs ?? 30_000,
        maxWait: options.maxWaitMs ?? 5_000,
      }
    );
  }

  private async bindTenant(
    tx: { $executeRaw: (query: TemplateStringsArray, ...values: unknown[]) => Promise<number>; $queryRaw: <R>(query: TemplateStringsArray, ...values: unknown[]) => Promise<R> },
    tenantId: string
  ): Promise<void> {
    await tx.$executeRaw`SELECT app.set_tenant_context(${tenantId}::uuid)`;

    // Defence in depth outside production: prove the GUC actually took effect
    // rather than trusting that it did.
    if (!this.config.isProduction) {
      const rows = await tx.$queryRaw<Array<{ tenant: string | null }>>`
        SELECT app.current_tenant_id()::text AS tenant
      `;
      const applied = rows[0]?.tenant;
      if (applied !== tenantId) {
        this.logger.error(`Tenant context failed to apply. expected=${tenantId} actual=${applied}`);
        throw new Error('Failed to establish tenant context for this transaction.');
      }
    }
  }
}
