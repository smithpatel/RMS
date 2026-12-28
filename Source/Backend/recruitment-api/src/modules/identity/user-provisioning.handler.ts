import { Injectable, Logger } from '@nestjs/common';

import { CognitoAdminService } from '../../common/auth/cognito-admin.service';
import { AppConfigService } from '../../config';
import { PlatformPrismaService } from '../../common/database/prisma.service';
import { DOMAIN_EVENTS, type DomainEventType } from '../../common/events/domain-events';
import type { OutboxHandler } from '../../common/events/outbox.dispatcher';

interface UserRow {
  user_id: string;
  tenant_id: string;
  email: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  company_name: string;
  company_contact_email: string | null;
  already_linked: boolean;
}

/**
 * Provisions the Cognito identity for an invited user.
 *
 * Runs from the outbox rather than inline with the create, because creating a
 * Cognito user is an external side effect that cannot participate in the
 * database transaction. Doing it here means:
 *   * a rolled back create never leaves an orphaned Cognito identity;
 *   * a transient Cognito outage retries with backoff instead of failing the
 *     API call;
 *   * repeated delivery is harmless, because the handler checks for an
 *     existing link and an existing Cognito user before creating either.
 *
 * No password is generated, read or stored anywhere in this flow. Cognito
 * creates its own temporary credential and delivers the invitation itself.
 */
@Injectable()
export class UserProvisioningHandler implements OutboxHandler {
  readonly eventTypes: readonly DomainEventType[] = [DOMAIN_EVENTS.USER_INVITED];

  private readonly logger = new Logger(UserProvisioningHandler.name);

  constructor(
    private readonly platform: PlatformPrismaService,
    private readonly cognito: CognitoAdminService,
    private readonly config: AppConfigService
  ) {}

  async handle(event: {
    tenantId: string;
    aggregateId: string;
    payload: Record<string, unknown>;
  }): Promise<void> {
    const userId = String(event.payload.userId ?? event.aggregateId);

    const rows = await this.platform.client.$queryRaw<UserRow[]>`
      SELECT u.id            AS user_id,
             u.tenant_id     AS tenant_id,
             u.email         AS email,
             u.first_name    AS first_name,
             u.last_name     AS last_name,
             u.display_name  AS display_name,
             c.display_name  AS company_name,
             c.primary_contact_email AS company_contact_email,
             EXISTS (
               SELECT 1 FROM rms.cognito_identity_links l
                WHERE l.user_id = u.id AND l.is_active = TRUE
             ) AS already_linked
        FROM rms.users u
        JOIN rms.companies c ON c.tenant_id = u.tenant_id AND c.is_deleted = FALSE
       WHERE u.id = ${userId}::uuid
         AND u.is_deleted = FALSE
    `;

    const user = rows[0];

    if (!user) {
      // The user was deleted before the event was dispatched. Nothing to do -
      // returning normally marks the event PROCESSED rather than retrying.
      this.logger.warn(`Skipping provisioning for missing user ${userId}`);
      return;
    }

    if (user.already_linked) {
      this.logger.debug(`User ${userId} already has an identity link; skipping.`);
      await this.queueInvitation(user, event.payload);
      return;
    }

    // A Cognito user without a link means someone created the identity outside
    // this workflow. Creating a second one would silently split the account, so
    // fail loudly and let the event dead-letter for a human to resolve.
    if (await this.cognito.userExists(user.email)) {
      throw new Error(
        `Cognito already has a user for ${user.user_id} but no identity link exists. Resolve manually before retrying.`
      );
    }

    const identity = await this.cognito.provisionUser({
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
    });

    await this.platform.client.$executeRaw`
      INSERT INTO rms.cognito_identity_links
             (cognito_sub, cognito_username, user_pool_id, user_id, tenant_id, email_at_link_time, is_active)
      VALUES (${identity.cognitoSub}, ${identity.cognitoUsername}, ${this.config.cognito.userPoolId},
              ${user.user_id}::uuid, ${user.tenant_id}::uuid, ${user.email}, TRUE)
      ON CONFLICT (user_pool_id, cognito_sub, user_id) DO NOTHING
    `;

    await this.queueInvitation(user, event.payload);

    this.logger.log(`Provisioned identity for user ${userId}`);
  }

  private async queueInvitation(user: UserRow, payload: Record<string, unknown>): Promise<void> {
    const isCompanyAdmin = payload.isCompanyAdmin === true;
    const roleCodes = Array.isArray(payload.roleCodes) ? (payload.roleCodes as string[]) : [];

    await this.platform.client.$executeRaw`
      INSERT INTO rms.notifications
             (tenant_id, template_code, channel, recipient_user_id, recipient_address_hash,
              recipient_display_name, template_data, related_entity_type, related_entity_id, send_status)
      VALUES (${user.tenant_id}::uuid,
              ${isCompanyAdmin ? 'COMPANY_ADMIN_INVITATION' : 'USER_INVITATION'},
              'EMAIL',
              ${user.user_id}::uuid,
              encode(extensions.digest(lower(btrim(${user.email})), 'sha256'), 'hex'),
              ${user.display_name ?? `${user.first_name} ${user.last_name}`},
              ${JSON.stringify({
                firstName: user.first_name,
                companyName: user.company_name,
                companyContactEmail: user.company_contact_email,
                roleNames: roleCodes.join(', ').replace(/_/g, ' ').toLowerCase(),
                loginUrl: this.config.cognito.domain ?? this.config.interview.linkBaseUrl,
                platformName: 'Recruitment Platform',
                supportEmail: this.config.email.fromAddress,
                invitedByName: 'your administrator',
              })}::jsonb,
              'user',
              ${user.user_id}::uuid,
              'QUEUED')
    `;
  }
}
