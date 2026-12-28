import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import { type TenantTx } from '../../common/database/tenant-transaction.service';
import { redact } from '../../common/logging/redaction';
import { RequestContextService } from '../../common/tenant/request-context.service';
import type { DomainEventType } from '../../common/events/domain-events';

export interface OutboxMessage<TPayload = Record<string, unknown>> {
  eventType: DomainEventType;
  aggregateType: string;
  aggregateId: string;
  payload: TPayload;
  eventVersion?: number;
  /** Delay first delivery, e.g. an interview reminder scheduled for later. */
  availableAt?: Date;
  headers?: Record<string, string>;
}

/**
 * Transactional outbox writer.
 *
 * The rule the whole design rests on: a business change and the events it
 * causes are written in ONE transaction. There is no code path that sends an
 * email or calls Stripe inline, so a rollback can never leave a side effect
 * behind, and a commit can never lose one.
 *
 * Payloads are redacted on the way in. An outbox row may be read by a worker
 * minutes later, shipped to an external system once a module is extracted, and
 * retained for debugging - none of which should ever expose a token or a salary.
 */
@Injectable()
export class OutboxService {
  constructor(private readonly context: RequestContextService) {}

  async publish<TPayload extends Record<string, unknown>>(
    tx: TenantTx,
    message: OutboxMessage<TPayload>,
    tenantId?: string
  ): Promise<string> {
    const resolvedTenantId = tenantId ?? this.context.requireTenantId();
    const id = randomUUID();

    await tx.$executeRaw`
      INSERT INTO rms.outbox_events
             (id, tenant_id, event_type, event_version, aggregate_type, aggregate_id,
              payload, headers, status, available_at, correlation_id, created_by)
      VALUES (${id}::uuid,
              ${resolvedTenantId}::uuid,
              ${message.eventType},
              ${message.eventVersion ?? 1},
              ${message.aggregateType},
              ${message.aggregateId}::uuid,
              ${JSON.stringify(redact(message.payload))}::jsonb,
              ${JSON.stringify(message.headers ?? {})}::jsonb,
              'PENDING',
              ${message.availableAt ?? new Date()},
              ${this.context.correlationId},
              ${this.context.userId ?? null}::uuid)
    `;

    return id;
  }

  async publishMany(
    tx: TenantTx,
    messages: OutboxMessage[],
    tenantId?: string
  ): Promise<string[]> {
    const ids: string[] = [];
    for (const message of messages) {
      ids.push(await this.publish(tx, message, tenantId));
    }
    return ids;
  }
}
