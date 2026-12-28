import { AsyncLocalStorage } from 'node:async_hooks';

import { Injectable } from '@nestjs/common';
import type { PermissionCode, RoleCode } from '@rms/shared';

/**
 * The authenticated principal for the current request.
 *
 * Populated by CognitoAuthGuard from a verified access token plus the database
 * lookup of membership, status and roles. Nothing here is taken from a request
 * body or a client-supplied header other than the tenant hint, which is always
 * re-validated against the user's memberships.
 */
export interface Principal {
  userId: string;
  tenantId: string;
  companyId: string | null;
  cognitoSub: string;
  email: string;
  displayName: string;
  roles: RoleCode[];
  permissions: ReadonlySet<PermissionCode>;
  isPlatformAdmin: boolean;
  userType: 'EMPLOYEE' | 'CANDIDATE' | 'SERVICE';
}

/**
 * A candidate authenticated by a one-time interview access token rather than by
 * Cognito. Deliberately a different shape so no code path can confuse the two.
 */
export interface InterviewPrincipal {
  tenantId: string;
  interviewId: string;
  interviewAccessTokenId: string;
  candidateId: string;
  candidateJobApplicationId: string;
  sessionId: string | null;
}

export interface RequestContext {
  correlationId: string;
  requestedAt: Date;
  method?: string;
  path?: string;
  sourceIpHash?: string;
  userAgentHash?: string;
  principal?: Principal;
  interviewPrincipal?: InterviewPrincipal;
  /**
   * Tenant bound to this request. Set only after the guard has confirmed the
   * principal is a member of it. Services read it through
   * RequestContextService.requireTenantId().
   */
  tenantId?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

@Injectable()
export class RequestContextService {
  run<T>(context: RequestContext, callback: () => T): T {
    return storage.run(context, callback);
  }

  get(): RequestContext | undefined {
    return storage.getStore();
  }

  getOrThrow(): RequestContext {
    const context = storage.getStore();
    if (!context) {
      throw new Error('Request context is not available outside a request or job scope.');
    }
    return context;
  }

  get correlationId(): string {
    return storage.getStore()?.correlationId ?? 'no-correlation-id';
  }

  get principal(): Principal | undefined {
    return storage.getStore()?.principal;
  }

  get interviewPrincipal(): InterviewPrincipal | undefined {
    return storage.getStore()?.interviewPrincipal;
  }

  get tenantId(): string | undefined {
    return storage.getStore()?.tenantId;
  }

  get userId(): string | undefined {
    return storage.getStore()?.principal?.userId;
  }

  /**
   * Tenant-scoped services call this rather than reading tenantId directly, so
   * a missing context fails loudly instead of silently querying with no filter.
   */
  requireTenantId(): string {
    const tenantId = storage.getStore()?.tenantId;
    if (!tenantId) {
      throw new Error('Tenant context is required for this operation but was not established.');
    }
    return tenantId;
  }

  setPrincipal(principal: Principal): void {
    const context = this.getOrThrow();
    context.principal = principal;
    context.tenantId = principal.tenantId;
  }

  setInterviewPrincipal(principal: InterviewPrincipal): void {
    const context = this.getOrThrow();
    context.interviewPrincipal = principal;
    context.tenantId = principal.tenantId;
  }
}
