import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type { NotificationTemplateCode } from '@rms/shared';

import { PlatformPrismaService } from '../../common/database/prisma.service';
import { TenantTransactionService } from '../../common/database/tenant-transaction.service';
import { EmailPort } from '../../common/notifications/email.port';
import { AppConfigService } from '../../config';
import { TemplateRenderer } from './template-renderer.service';

interface QueuedNotification {
  id: string;
  tenant_id: string;
  template_code: string;
  recipient_user_id: string | null;
  recipient_candidate_id: string | null;
  recipient_display_name: string | null;
  template_data: Record<string, unknown>;
  attempt_count: number;
}

/**
 * Delivers queued notifications.
 *
 * Claims rows with FOR UPDATE SKIP LOCKED so multiple API tasks can run the
 * worker without double-sending.
 *
 * The recipient's plaintext address is resolved HERE, from the user or
 * candidate row, under an explicit tenant context. rms.notifications only ever
 * stores a keyed hash of it, so the notification table never becomes a second
 * unprotected copy of everyone's email address.
 */
@Injectable()
export class NotificationWorker implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationWorker.name);
  private running = false;
  private stopped = false;

  constructor(
    private readonly platform: PlatformPrismaService,
    private readonly transactions: TenantTransactionService,
    private readonly renderer: TemplateRenderer,
    private readonly email: EmailPort,
    private readonly config: AppConfigService
  ) {}

  onModuleDestroy(): void {
    this.stopped = true;
  }

  @Interval('notification-dispatch', 5_000)
  async dispatch(): Promise<void> {
    if (!this.config.outbox.enabled || this.running || this.stopped) return;

    this.running = true;
    try {
      const claimed = await this.claim();
      for (const notification of claimed) {
        await this.send(notification);
      }
    } catch (error) {
      this.logger.error(`Notification dispatch failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async claim(): Promise<QueuedNotification[]> {
    return this.platform.client.$queryRaw<QueuedNotification[]>`
      WITH claimed AS (
        SELECT id FROM rms.notifications
         WHERE send_status = 'QUEUED'
           AND attempt_count < 5
         ORDER BY queued_at
         FOR UPDATE SKIP LOCKED
         LIMIT 25
      )
      UPDATE rms.notifications n
         SET send_status   = 'SENDING',
             attempt_count = n.attempt_count + 1
        FROM claimed
       WHERE n.id = claimed.id
      RETURNING n.id, n.tenant_id, n.template_code, n.recipient_user_id,
                n.recipient_candidate_id, n.recipient_display_name,
                n.template_data, n.attempt_count
    `;
  }

  private async send(notification: QueuedNotification): Promise<void> {
    try {
      const recipient = await this.resolveRecipient(notification);

      if (!recipient) {
        await this.markSuppressed(notification.id, 'Recipient no longer exists or has no address');
        return;
      }

      const rendered = await this.transactions.runForTenant(notification.tenant_id, (tx) =>
        this.renderer.render(
          tx,
          notification.template_code as NotificationTemplateCode,
          notification.template_data
        )
      );

      const result = await this.email.send({
        to: recipient.email,
        toName: notification.recipient_display_name ?? undefined,
        subject: rendered.subject,
        textBody: rendered.textBody,
        htmlBody: rendered.htmlBody ?? undefined,
        notificationId: notification.id,
        tags: { templateCode: notification.template_code },
        attachments:
          typeof notification.template_data.offerLetterPdfBase64 === 'string'
            ? [{
                filename:
                  typeof notification.template_data.offerLetterFileName === 'string'
                    ? notification.template_data.offerLetterFileName
                    : 'offer-letter.pdf',
                contentType: 'application/pdf',
                content: Buffer.from(notification.template_data.offerLetterPdfBase64, 'base64'),
              }]
            : undefined,
      });

      await this.platform.client.$executeRaw`
        UPDATE rms.notifications
           SET send_status         = 'SENT',
               sent_at             = ${result.acceptedAt},
               provider_message_id = ${result.providerMessageId},
               failure_reason      = NULL
         WHERE id = ${notification.id}::uuid
      `;

      await this.platform.client.$executeRaw`
        INSERT INTO rms.email_delivery_events
               (tenant_id, notification_id, provider, provider_message_id, event_type, occurred_at)
        VALUES (${notification.tenant_id}::uuid, ${notification.id}::uuid, 'SES',
                ${result.providerMessageId}, 'SEND', now())
      `;
    } catch (error) {
      await this.markFailed(notification, error as Error);
    }
  }

  /**
   * Reads the address under a tenant context so RLS still applies even though
   * the worker runs on the platform connection for queue management.
   */
  private async resolveRecipient(
    notification: QueuedNotification
  ): Promise<{ email: string } | null> {
    return this.transactions.runForTenant(notification.tenant_id, async (tx) => {
      if (notification.recipient_user_id) {
        const rows = await tx.$queryRaw<Array<{ email: string }>>`
          SELECT email FROM rms.users
           WHERE id = ${notification.recipient_user_id}::uuid AND is_deleted = FALSE
        `;
        return rows[0] ?? null;
      }

      if (notification.recipient_candidate_id) {
        const rows = await tx.$queryRaw<Array<{ email: string }>>`
          SELECT email FROM rms.candidates
           WHERE id = ${notification.recipient_candidate_id}::uuid AND is_deleted = FALSE
        `;
        return rows[0] ?? null;
      }

      return null;
    });
  }

  private async markSuppressed(id: string, reason: string): Promise<void> {
    await this.platform.client.$executeRaw`
      UPDATE rms.notifications
         SET send_status = 'SUPPRESSED', failed_at = now(), failure_reason = ${reason}
       WHERE id = ${id}::uuid
    `;
  }

  private async markFailed(notification: QueuedNotification, error: Error): Promise<void> {
    const exhausted = notification.attempt_count >= 5;

    await this.platform.client.$executeRaw`
      UPDATE rms.notifications
         SET send_status    = ${exhausted ? 'FAILED' : 'QUEUED'},
             failed_at      = ${exhausted ? new Date() : null},
             failure_reason = ${error.message.slice(0, 500)}
       WHERE id = ${notification.id}::uuid
    `;

    const level = exhausted ? 'error' : 'warn';
    this.logger[level](
      `Notification ${notification.id} (${notification.template_code}) failed on attempt ${notification.attempt_count}: ${error.message}`
    );
  }
}
