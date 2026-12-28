import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FeatureCode } from '@rms/shared';

import {
  INTERVIEW_TOKEN_KEY,
  IS_PUBLIC_KEY,
  REQUIRED_FEATURES_KEY,
} from '../decorators/authorization.decorators';
import { EntitlementService } from '../../modules/entitlements/entitlement.service';
import { RequestContextService } from '../tenant/request-context.service';

/**
 * Plan gating.
 *
 * Only ever consults the backend entitlement calculation - a plan code or
 * feature flag sent by the browser is ignored. Numeric limits are NOT checked
 * here: they depend on current usage and must be evaluated inside the same
 * transaction as the create they guard, so services call
 * EntitlementService.assertWithinLimit() at that point instead.
 */
@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlements: EntitlementService,
    private readonly context: RequestContextService
  ) {}

  async canActivate(executionContext: ExecutionContext): Promise<boolean> {
    const targets = [executionContext.getHandler(), executionContext.getClass()];

    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) ||
      this.reflector.getAllAndOverride<boolean>(INTERVIEW_TOKEN_KEY, targets)
    ) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<FeatureCode[]>(REQUIRED_FEATURES_KEY, targets);
    if (!required?.length) return true;

    const principal = this.context.principal;
    // Platform administration is not billed against a customer plan.
    if (!principal || principal.isPlatformAdmin) return true;

    for (const feature of required) {
      await this.entitlements.assertFeature(feature, principal.tenantId);
    }

    return true;
  }
}
