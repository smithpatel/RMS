import { Module } from '@nestjs/common';

import { UserProvisioningHandler } from './user-provisioning.handler';
import { UserStatusSyncHandler } from './user-status-sync.handler';

/**
 * Identity lifecycle.
 *
 * Owns the mapping between application users and Cognito subjects. Exports its
 * outbox handlers so the dispatcher can pick them up without the companies or
 * users modules knowing they exist.
 */
@Module({
  providers: [UserProvisioningHandler, UserStatusSyncHandler],
  exports: [UserProvisioningHandler, UserStatusSyncHandler],
})
export class IdentityModule {}
