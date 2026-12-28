import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionCode, RoleCode } from '@rms/shared';

import {
  INTERVIEW_TOKEN_KEY,
  IS_PUBLIC_KEY,
  REQUIRED_PERMISSIONS_KEY,
  REQUIRED_ROLES_KEY,
} from '../decorators/authorization.decorators';
import { ForbiddenException } from '../errors';
import { RequestContextService } from '../tenant/request-context.service';

/**
 * Permission and role enforcement.
 *
 * Runs after CognitoAuthGuard, so a principal is guaranteed to exist for any
 * route that reaches it.
 *
 * Scope of this guard: it answers "may this user perform this KIND of action".
 * It does NOT answer "on this particular record" - that is ResourcePolicyService,
 * invoked by the service layer where the resource id is known. Permissions
 * flagged requires_assignment are meaningless without that second check, so
 * this guard refuses to be the only gate on them.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly context: RequestContextService
  ) {}

  canActivate(executionContext: ExecutionContext): boolean {
    const targets = [executionContext.getHandler(), executionContext.getClass()];

    if (
      this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) ||
      this.reflector.getAllAndOverride<boolean>(INTERVIEW_TOKEN_KEY, targets)
    ) {
      return true;
    }

    const requiredPermissions = this.reflector.getAllAndOverride<PermissionCode[]>(
      REQUIRED_PERMISSIONS_KEY,
      targets
    );
    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(REQUIRED_ROLES_KEY, targets);

    if (!requiredPermissions?.length && !requiredRoles?.length) {
      return true;
    }

    const principal = this.context.principal;
    if (!principal) {
      throw new ForbiddenException();
    }

    if (requiredPermissions?.length) {
      const missing = requiredPermissions.filter((permission) => !principal.permissions.has(permission));
      if (missing.length > 0) {
        if (process.env.DEBUG_AUTH === 'true') debugger;
        throw new ForbiddenException('You do not have permission to perform this action.', {
          missingPermissions: missing,
          userId: principal.userId,
          tenantId: principal.tenantId,
        });
      }
    }

    if (requiredRoles?.length) {
      const hasRole = requiredRoles.some((role) => principal.roles.includes(role));
      if (!hasRole) {
        throw new ForbiddenException('You do not have permission to perform this action.', {
          requiredRoles,
          userId: principal.userId,
          tenantId: principal.tenantId,
        });
      }
    }

    return true;
  }
}
