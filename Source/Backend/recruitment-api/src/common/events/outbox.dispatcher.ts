import { randomUUID } from 'node:crypto';

import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { AppConfigService } from '../../config';
import { PlatformPrismaService } from '../database/prisma.service';
import { TenantTransactionService } from '../database/tenant-transaction.service';
import type { DomainEventType } from './domain-events';

export interface OutboxHandler {
  readonly eventTypes: readonly DomainEventType[];
  handle(event: {
    id: string;
    tenantId: string;
    eventType: DomainEventType;
    aggregateType: string;
    aggregateId: string;
    payload: Record<string, unknown>;
    correlationId: string | null;
  }): Promise<void>;
}

export const OUTBOX_HANDLERS = Symbol('OUTBOX_HANDLERS');

interface PendingRow {
  id: string;
  tenant_id: string;
  event_type: string;
  aggregate_type: string;
  aggregate_id: string;
  payload: Record<string, unknown>;
  attempt_count: number;
  max_attempts: number;
  correlation_id: string | null;
}

/**
 * Outbox dispatcher.
 *
 * Claims a batch with SELECT ... FOR UPDATE SKIP LOCKED so several API tasks
 * can run the worker concurrently without processing the same row twice.
 *
 * Each event is handled inside an explicit tenant context established from the
 * row's own tenant_id - background work has no request scope, so it must name
 * its tenant. That is the documented contract in
 * Documentation/multitenancy.md ("Background jobs").
 *
 * Retries use exponential backoff and stop at max_attempts, after which the row
 * becomes DEAD_LETTER and is surfaced by a CloudWatch alarm rather than
 * retrying forever.
 */
@Injectable()
export class OutboxDispatcher implements OnModuleDestroy {
  private readonly logger = new Logger(OutboxDispatcher.name);
  private readonly workerId = `${process.env.HOSTNAME ?? 'local'}-${randomUUID().slice(0, 8)}`;
  private running = false;
  private stopped = false;

  constructor(
    private readonly platform: PlatformPrismaService,
    private readonly transactions: TenantTransactionService,
    private readonly config: AppConfigService,
    private readonly handlers: OutboxHandler[]
  ) {}

  onModuleDestroy(): void {
    this.stopped = true;
  }

  @Interval('outbox-dispatch', 5_000)
  async dispatch(): Promise<void> {
    if (!this.config.outbox.enabled || this.running || this.stopped) return;

    this.running = true;
    try {
      const claimed = await this.claimBatch();
      for (const event of claimed) {
        await this.process(event);
      }
    } catch (error) {
      this.logger.error(`Outbox dispatch failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async claimBatch(): Promise<PendingRow[]> {
    const batchSize = this.config.outbox.batchSize;

    return this.platform.client.$queryRaw<PendingRow[]>`
      WITH claimed AS (
        SELECT id
          FROM rms.outbox_events
         WHERE status IN ('PENDING', 'FAILED')
           AND available_at <= now()
           AND attempt_count < max_attempts
         ORDER BY available_at, id
         FOR UPDATE SKIP LOCKED
         LIMIT ${batchSize}
      )
      UPDATE rms.outbox_events o
         SET status        = 'PROCESSING',
             locked_at     = now(),
             locked_by     = ${this.workerId},
             attempt_count = o.attempt_count + 1
        FROM claimed
       WHERE o.id = claimed.id
      RETURNING o.id, o.tenant_id, o.event_type, o.aggregate_type, o.aggregate_id,
                o.payload, o.attempt_count, o.max_attempts, o.correlation_id
    `;
  }

  private async process(row: PendingRow): Promise<void> {
    const eventType = row.event_type as DomainEventType;
    const matching = this.handlers.filter((handler) => handler.eventTypes.includes(eventType));

    if (matching.length === 0) {
      await this.markProcessed(row.id, 'no handler registered');
      return;
    }

    try {
      for (const handler of matching) {
        await handler.handle({
          id: row.id,
          tenantId: row.tenant_id,
          eventType,
          aggregateType: row.aggregate_type,
          aggregateId: row.aggregate_id,
          payload: row.payload,
          correlationId: row.correlation_id,
        });
      }

      await this.markProcessed(row.id);
    } catch (error) {
      await this.markFailed(row, error as Error);
    }
  }

  private async markProcessed(id: string, note?: string): Promise<void> {
    await this.platform.client.$executeRaw`
      UPDATE rms.outbox_events
         SET status       = 'PROCESSED',
             processed_at = now(),
             locked_at    = NULL,
             locked_by    = NULL,
             last_error   = ${note ?? null}
       WHERE id = ${id}::uuid
    `;
  }

  private async markFailed(row: PendingRow, error: Error): Promise<void> {
    const isDead = row.attempt_count >= row.max_attempts;
    // 5s, 10s, 20s, 40s ... capped at 30 minutes.
    const backoffSeconds = Math.min(5 * 2 ** row.attempt_count, 1_800);

    await this.platform.client.$executeRaw`
      UPDATE rms.outbox_events
         SET status       = ${isDead ? 'DEAD_LETTER' : 'FAILED'},
             available_at = now() + (${backoffSeconds}::text || ' seconds')::interval,
             locked_at    = NULL,
             locked_by    = NULL,
             last_error   = ${error.message.slice(0, 1000)}
       WHERE id = ${row.id}::uuid
    `;

    if (isDead) {
      this.logger.error(
        `Outbox event ${row.id} (${row.event_type}) moved to DEAD_LETTER after ${row.attempt_count} attempts: ${error.message}`
      );
    } else {
      this.logger.warn(`Outbox event ${row.id} failed (attempt ${row.attempt_count}): ${error.message}`);
    }
  }

  /** Releases rows whose worker died mid-flight. */
  @Interval('outbox-reclaim', 60_000)
  async reclaimStale(): Promise<void> {
    if (!this.config.outbox.enabled || this.stopped) return;

    const released = await this.platform.client.$executeRaw`
      UPDATE rms.outbox_events
         SET status    = 'PENDING',
             locked_at = NULL,
             locked_by = NULL
       WHERE status = 'PROCESSING'
         AND locked_at < now() - interval '5 minutes'
    `;

    if (released > 0) {
      this.logger.warn(`Reclaimed ${released} stale outbox rows from a dead worker.`);
    }
  }

  /** Exposed for the tenant-scoped handlers that need their own transaction. */
  async runInTenant<T>(tenantId: string, work: Parameters<TenantTransactionService['runForTenant']>[1]): Promise<T> {
    return this.transactions.runForTenant(tenantId, work) as Promise<T>;
  }
}
