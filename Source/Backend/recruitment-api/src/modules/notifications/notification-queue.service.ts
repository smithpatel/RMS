import { createHmac, randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import type { NotificationTemplateCode } from '@rms/shared';

import { AppConfigService } from '../../config';
import { type TenantTx } from '../../common/database/tenant-transaction.service';
import { RequestContextService } from '../../common/tenant/request-context.service';

export interface QueueNotificationInput {
  templateCode: NotificationTemplateCode;
  recipientUserId?: string | null;
  recipientCandidateId?: string | null;
  /** Resolved at send time from the user/candidate row; only its hash is stored. */
  recipientAddress: string;
  recipientDisplayName?: string | null;
  templateData: Record<string, unknown>;
  relatedEntityType?: string;
  relatedEntityId?: string;
}

/**
 * Queues an rms.notifications row inside the caller's transaction.
 *
 * Nothing is sent here. The outbox dispatcher picks the row up afterwards, so a
 * rolled back business transaction cannot leave a queued email behind.
 *
 * The recipient address is stored only as a keyed hash - the plaintext is
 * re-resolved from the user or candidate row at send time. That keeps the
 * notification table from becoming a second, unprotected copy of everyone's
 * email address.
 */
@Injectable()
export class NotificationQueueService {
  constructor(
    private readonly config: AppConfigService,
    private readonly context: RequestContextService
  ) {}

  async queue(tx: TenantTx, input: QueueNotificationInput, tenantId?: string): Promise<string> {
    const resolvedTenantId = tenantId ?? this.context.requireTenantId();
    const id = randomUUID();

    this.assertNoSensitiveData(input.templateData);

    await tx.$executeRaw`
      INSERT INTO rms.notifications
             (id, tenant_id, template_code, channel,
              recipient_user_id, recipient_candidate_id, recipient_address_hash, recipient_display_name,
              template_data, related_entity_type, related_entity_id,
              send_status, correlation_id, created_by)
      VALUES (${id}::uuid,
              ${resolvedTenantId}::uuid,
              ${input.templateCode},
              'EMAIL',
              ${input.recipientUserId ?? null}::uuid,
              ${input.recipientCandidateId ?? null}::uuid,
              ${this.hashAddress(input.recipientAddress)},
              ${input.recipientDisplayName ?? null},
              ${JSON.stringify(input.templateData)}::jsonb,
              ${input.relatedEntityType ?? null},
              ${input.relatedEntityId ?? null}::uuid,
              'QUEUED',
              ${this.context.correlationId},
              ${this.context.userId ?? null}::uuid)
    `;

    return id;
  }

  private hashAddress(address: string): string {
    return createHmac('sha256', this.config.piiHashSecret)
      .update(address.trim().toLowerCase())
      .digest('hex');
  }

  /**
   * Template data is merge values only. Compensation, scores and answer keys
   * must never be persisted here, so a mistake fails loudly in development
   * rather than quietly shipping a salary figure in an email.
   */
  private assertNoSensitiveData(data: Record<string, unknown>): void {
    const forbidden = [
      'salary',
      'ctc',
      'compensation',
      'score',
      'rating',
      'correctoption',
      'modelanswer',
      'token',
      'password',
    ];

    const offending = Object.keys(data).filter((key) => {
      const normalised = key.toLowerCase().replace(/[-_\s]/g, '');
      // interviewUrl legitimately carries the one-time link; it is allowed.
      if (normalised === 'interviewurl' || normalised === 'offerportalurl') return false;
      return forbidden.some((needle) => normalised.includes(needle));
    });

    if (offending.length > 0) {
      throw new Error(
        `Notification template data may not contain sensitive keys: ${offending.join(', ')}`
      );
    }
  }
}
