import { Injectable, Logger } from '@nestjs/common';

import { CognitoAdminService } from '../../common/auth/cognito-admin.service';
import { PlatformPrismaService } from '../../common/database/prisma.service';
import { DOMAIN_EVENTS, type DomainEventType } from '../../common/events/domain-events';
import type { OutboxHandler } from '../../common/events/outbox.dispatcher';

/**
 * Keeps the Cognito account in step with the application account.
 *
 * The database is already authoritative for API access - PrincipalResolver
 * rejects a disabled user on the very next request - so this handler exists to
 * close the remaining gap: an existing refresh token could still mint new
 * access tokens until Cognito itself is told. Running it from the outbox means
 * a Cognito outage delays that revocation but never blocks, or silently skips,
 * the disable itself.
 */
@Injectable()
export class UserStatusSyncHandler implements OutboxHandler {
  readonly eventTypes: readonly DomainEventType[] = [
    DOMAIN_EVENTS.USER_DISABLED,
    DOMAIN_EVENTS.USER_ENABLED,
    DOMAIN_EVENTS.USER_EMAIL_CHANGED,
  ];

  private readonly logger = new Logger(UserStatusSyncHandler.name);

  constructor(
    private readonly platform: PlatformPrismaService,
    private readonly cognito: CognitoAdminService
  ) {}

  async handle(event: {
    eventType: DomainEventType;
    aggregateId: string;
    payload: Record<string, unknown>;
  }): Promise<void> {
    const userId = String(event.payload.userId ?? event.aggregateId);

    const rows = await this.platform.client.$queryRaw<Array<{ cognito_username: string | null; email: string }>>`
      SELECT l.cognito_username, u.email
        FROM rms.cognito_identity_links l
        JOIN rms.users u ON u.id = l.user_id
       WHERE l.user_id = ${userId}::uuid AND l.is_active = TRUE
       LIMIT 1
    `;

    const identity = rows[0];
    if (!identity?.cognito_username) {
      // The identity was never provisioned, so there is nothing to synchronize.
      this.logger.debug(`No active identity link for user ${userId}; nothing to sync.`);
      return;
    }
    const username = identity.cognito_username;

    if (event.eventType === DOMAIN_EVENTS.USER_EMAIL_CHANGED) {
      await this.cognito.updateEmail(username, identity.email);
      await this.platform.client.$executeRaw`
        UPDATE rms.cognito_identity_links
           SET email_at_link_time = ${identity.email}
         WHERE user_id = ${userId}::uuid AND is_active = TRUE
      `;
      this.logger.log(`Updated Cognito email for user ${userId}`);
      return;
    }

    if (event.eventType === DOMAIN_EVENTS.USER_DISABLED) {
      await this.cognito.disableUser(username);

      if (event.payload.deleted === true) {
        await this.platform.client.$executeRaw`
          UPDATE rms.cognito_identity_links
             SET is_active = FALSE, unlinked_at = now()
           WHERE user_id = ${userId}::uuid AND is_active = TRUE
        `;
      }

      this.logger.log(`Disabled Cognito account for user ${userId}`);
      return;
    }

    await this.cognito.enableUser(username);
    this.logger.log(`Enabled Cognito account for user ${userId}`);
  }
}
