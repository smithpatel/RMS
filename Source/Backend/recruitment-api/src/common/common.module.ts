import { Global, Module } from '@nestjs/common';

import { CognitoAdminService } from './auth/cognito-admin.service';
import { CognitoJwtVerifier } from './auth/cognito-jwt.verifier';
import { PrincipalResolver } from './auth/principal.resolver';
import { OutboxService } from './events/outbox.service';
import { RequestContextMiddleware } from './tenant/request-context.middleware';
import { RequestContextService } from './tenant/request-context.service';

/**
 * Cross-cutting infrastructure shared by every module.
 *
 * Guards are NOT registered here - they are bound globally in AppModule with
 * APP_GUARD so their execution order is explicit and reviewable in one place.
 */
@Global()
@Module({
  providers: [
    RequestContextService,
    RequestContextMiddleware,
    CognitoJwtVerifier,
    CognitoAdminService,
    PrincipalResolver,
    OutboxService,
  ],
  exports: [
    RequestContextService,
    RequestContextMiddleware,
    CognitoJwtVerifier,
    CognitoAdminService,
    PrincipalResolver,
    OutboxService,
  ],
})
export class CommonModule {}
