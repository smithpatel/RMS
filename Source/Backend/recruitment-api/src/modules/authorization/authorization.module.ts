import { Global, Module } from '@nestjs/common';

import { ResourcePolicyService } from './resource-policy.service';
import { SalaryAccessService } from './salary-access.service';

/**
 * Object-level authorization.
 *
 * Global because almost every module needs it, and because a module that
 * forgets to import it would otherwise silently skip the check.
 */
@Global()
@Module({
  providers: [ResourcePolicyService, SalaryAccessService],
  exports: [ResourcePolicyService, SalaryAccessService],
})
export class AuthorizationModule {}
