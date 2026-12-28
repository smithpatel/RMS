import { Module } from '@nestjs/common';

import { PlatformPrismaService } from '../../common/database/prisma.service';
import { TenantTransactionService } from '../../common/database/tenant-transaction.service';
import { OutboxDispatcher, type OutboxHandler } from '../../common/events/outbox.dispatcher';
import { AppConfigService } from '../../config';
import { IdentityModule } from '../identity/identity.module';
import { UserProvisioningHandler } from '../identity/user-provisioning.handler';
import { UserStatusSyncHandler } from '../identity/user-status-sync.handler';
import { NotificationWorker } from '../notifications/notification.worker';

/**
 * Background workers.
 *
 * Outbox handlers are assembled HERE rather than discovered, so the full list
 * of things that react to a domain event is visible in one file. A module that
 * publishes an event never knows who consumes it, which is what keeps the
 * module boundaries extractable later.
 *
 * Every worker is guarded by WORKERS_ENABLED, so a deployment can run
 * web-only tasks and a separate worker task from the same image.
 */
@Module({
  imports: [IdentityModule],
  providers: [
    NotificationWorker,
    {
      provide: OutboxDispatcher,
      inject: [
        PlatformPrismaService,
        TenantTransactionService,
        AppConfigService,
        UserProvisioningHandler,
        UserStatusSyncHandler,
      ],
      useFactory: (
        platform: PlatformPrismaService,
        transactions: TenantTransactionService,
        config: AppConfigService,
        userProvisioning: UserProvisioningHandler,
        userStatusSync: UserStatusSyncHandler
      ) => {
        const handlers: OutboxHandler[] = [userProvisioning, userStatusSync];
        return new OutboxDispatcher(platform, transactions, config, handlers);
      },
    },
  ],
  exports: [OutboxDispatcher],
})
export class WorkersModule {}
