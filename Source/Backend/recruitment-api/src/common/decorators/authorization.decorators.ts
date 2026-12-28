import { SetMetadata, applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiSecurity } from '@nestjs/swagger';
import type { FeatureCode, PermissionCode, RoleCode } from '@rms/shared';

/**
 * Authorization metadata.
 *
 * The default is DENY: APP_GUARD runs CognitoAuthGuard on every route, so a
 * controller is protected unless it explicitly opts out with @Public() or
 * @InterviewTokenAuth(). Forgetting a decorator therefore locks a route down
 * rather than opening it up.
 */

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const REQUIRED_PERMISSIONS_KEY = 'auth:permissions';
export const REQUIRED_ROLES_KEY = 'auth:roles';
export const REQUIRED_FEATURES_KEY = 'auth:features';
export const PLATFORM_ONLY_KEY = 'auth:platformOnly';
export const INTERVIEW_TOKEN_KEY = 'auth:interviewToken';
export const ALLOW_TENANTLESS_KEY = 'auth:allowTenantless';
export const IDEMPOTENT_KEY = 'auth:idempotent';
export const AUDIT_ACTION_KEY = 'audit:action';

/** No authentication at all. Use sparingly: health, metadata, webhook receivers. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Requires ALL listed permissions. Permissions marked requires_assignment in the
 * database are additionally checked against the caller's job/candidate
 * assignments by ResourcePolicyService.
 */
export const RequirePermissions = (...permissions: PermissionCode[]) =>
  applyDecorators(SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions), ApiBearerAuth());

/**
 * Requires ANY of the listed roles. Prefer @RequirePermissions - roles are a
 * coarse check kept for a few role-shaped endpoints such as the Super Admin
 * console.
 */
export const RequireRoles = (...roles: RoleCode[]) =>
  applyDecorators(SetMetadata(REQUIRED_ROLES_KEY, roles), ApiBearerAuth());

/** Requires the tenant's effective entitlement for every listed feature. */
export const RequireFeatures = (...features: FeatureCode[]) =>
  SetMetadata(REQUIRED_FEATURES_KEY, features);

/** Restricted to the platform tenant. Used by the Super Admin surface. */
export const PlatformOnly = () =>
  applyDecorators(SetMetadata(PLATFORM_ONLY_KEY, true), ApiBearerAuth());

/**
 * Authenticated by a one-time interview access token instead of Cognito.
 * Routes marked this way must never read `request.principal`.
 */
export const InterviewTokenAuth = () =>
  applyDecorators(SetMetadata(INTERVIEW_TOKEN_KEY, true), ApiSecurity('interview-token'));

/** Authenticated, but valid before a tenant is selected (for example /auth/context). */
export const AllowTenantless = () => SetMetadata(ALLOW_TENANTLESS_KEY, true);

/** Requires an Idempotency-Key header and replays the stored response on repeat. */
export const Idempotent = (scope: string) => SetMetadata(IDEMPOTENT_KEY, scope);

/** Writes an audit row for this route with the given action name. */
export const Audited = (action: string, entityType: string) =>
  SetMetadata(AUDIT_ACTION_KEY, { action, entityType });
