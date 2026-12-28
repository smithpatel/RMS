import { Injectable, Logger } from '@nestjs/common';
import { PERMISSIONS, type PermissionCode, type RoleCode } from '@rms/shared';

import { PlatformPrismaService } from '../database/prisma.service';
import {
  MembershipInactiveException,
  TenantLoginDisabledException,
  UnauthenticatedException,
  UserDisabledException,
} from '../errors';
import type { Principal } from '../tenant/request-context.service';

interface IdentityRow {
  user_id: string;
  tenant_id: string;
  company_id: string | null;
  email: string;
  first_name: string;
  last_name: string;
  display_name: string | null;
  user_type: 'EMPLOYEE' | 'CANDIDATE' | 'SERVICE';
  user_status: string;
  user_enabled: boolean;
  user_deleted: boolean;
  membership_status: string | null;
  membership_enabled: boolean | null;
  membership_deleted: boolean | null;
  tenant_type: string;
  tenant_status: string;
  tenant_login_enabled: boolean;
  tenant_deleted: boolean;
  role_codes: string[] | null;
  permission_codes: string[] | null;
}

/**
 * Turns a verified Cognito subject into an authorized Principal.
 *
 * Runs on the PLATFORM connection because identity resolution necessarily
 * happens before a tenant context can exist - rms.cognito_identity_links is
 * unreadable to the ordinary API role by design.
 *
 * Every check below is a hard stop, evaluated in order:
 *   1. the sub maps to an active identity link
 *   2. the user row is not deleted, is enabled, and is not ARCHIVED/LOCKED
 *   3. the tenant membership is ACTIVE and enabled
 *   4. the tenant is not deleted, is ACTIVE, and has login enabled
 *
 * Roles and permissions come from PostgreSQL, never from Cognito groups.
 */
@Injectable()
export class PrincipalResolver {
  private readonly logger = new Logger(PrincipalResolver.name);

  constructor(private readonly platform: PlatformPrismaService) {}

  async resolve(
    cognitoSub: string,
    userPoolId: string,
    requestedTenantId?: string
  ): Promise<Principal> {
    const rows = await this.platform.client.$queryRaw<IdentityRow[]>`
      SELECT  u.id                AS user_id,
              u.tenant_id         AS tenant_id,
              c.id                AS company_id,
              u.email             AS email,
              u.first_name        AS first_name,
              u.last_name         AS last_name,
              u.display_name      AS display_name,
              u.user_type         AS user_type,
              u.status            AS user_status,
              u.is_enabled        AS user_enabled,
              u.is_deleted        AS user_deleted,
              m.membership_status AS membership_status,
              m.is_enabled        AS membership_enabled,
              m.is_deleted        AS membership_deleted,
              t.tenant_type       AS tenant_type,
              t.status            AS tenant_status,
              t.login_enabled     AS tenant_login_enabled,
              t.is_deleted        AS tenant_deleted,
              ARRAY(
                SELECT r.role_code
                  FROM rms.user_roles ur
                  JOIN rms.roles r ON r.id = ur.role_id
                 WHERE ur.user_id = u.id
                   AND ur.tenant_id = u.tenant_id
                   AND ur.is_deleted = FALSE
                   AND (ur.expires_at IS NULL OR ur.expires_at > now())
              ) AS role_codes,
              ARRAY(
                SELECT DISTINCT p.permission_code
                  FROM rms.user_roles ur
                  JOIN rms.role_permissions rp ON rp.role_id = ur.role_id
                  JOIN rms.permissions p ON p.id = rp.permission_id
                 WHERE ur.user_id = u.id
                   AND ur.tenant_id = u.tenant_id
                   AND ur.is_deleted = FALSE
                   AND (ur.expires_at IS NULL OR ur.expires_at > now())
              ) AS permission_codes
        FROM rms.cognito_identity_links l
        JOIN rms.users   u ON u.id = l.user_id
        JOIN rms.tenants t ON t.id = u.tenant_id
        LEFT JOIN rms.user_tenant_memberships m
               ON m.user_id = u.id AND m.tenant_id = u.tenant_id AND m.is_deleted = FALSE
        LEFT JOIN rms.companies c
               ON c.tenant_id = u.tenant_id AND c.is_deleted = FALSE
       WHERE l.cognito_sub = ${cognitoSub}
         AND l.user_pool_id = ${userPoolId}
         AND l.is_active = TRUE
    `;

    if (rows.length === 0) {
      // The token is genuine but no application identity is linked. Treat it as
      // unauthenticated rather than explaining the difference.
      this.logger.warn(`No active identity link for the presented subject`);
      throw new UnauthenticatedException();
    }

    const identity = this.selectIdentity(rows, requestedTenantId);

    if (identity.user_deleted || !identity.user_enabled || ['DISABLED', 'ARCHIVED', 'LOCKED'].includes(identity.user_status)) {
      throw new UserDisabledException();
    }

    if (!identity.membership_status || identity.membership_deleted || identity.membership_enabled !== true) {
      throw new MembershipInactiveException();
    }

    if (identity.membership_status !== 'ACTIVE') {
      throw new MembershipInactiveException();
    }

    if (identity.tenant_deleted || identity.tenant_status !== 'ACTIVE' || !identity.tenant_login_enabled) {
      throw new TenantLoginDisabledException();
    }

    const roles = (identity.role_codes ?? []) as RoleCode[];
    const permissions = new Set<PermissionCode>((identity.permission_codes ?? []) as PermissionCode[]);

    // A CANDIDATE-type user reaching a Cognito-protected route would be a
    // configuration error; it must never inherit staff permissions.
    if (identity.user_type === 'CANDIDATE') {
      permissions.clear();
      permissions.add(PERMISSIONS.FILE_DOWNLOAD);
    }

    return {
      userId: identity.user_id,
      tenantId: identity.tenant_id,
      companyId: identity.company_id,
      cognitoSub,
      email: identity.email,
      displayName: identity.display_name ?? `${identity.first_name} ${identity.last_name}`.trim(),
      roles,
      permissions,
      isPlatformAdmin: identity.tenant_type === 'PLATFORM' && roles.includes('SUPER_ADMIN'),
      userType: identity.user_type,
    };
  }

  /**
   * A subject may be linked to more than one tenant. The client may hint which
   * one it wants, but the hint is only honoured if a matching membership was
   * actually returned - it can never be used to reach a tenant the user is not
   * a member of.
   */
  private selectIdentity(rows: IdentityRow[], requestedTenantId?: string): IdentityRow {
    const matchingRows = requestedTenantId
      ? rows.filter((row) => row.tenant_id === requestedTenantId)
      : rows;

    if (matchingRows.length === 0) {
      throw new MembershipInactiveException();
    }

    const identities = new Map<string, IdentityRow>();
    for (const row of matchingRows) {
      const key = `${row.user_id}:${row.tenant_id}`;
      if (!identities.has(key)) identities.set(key, row);
    }

    if (identities.size !== 1) {
      this.logger.warn('Multiple RMS identities matched the Cognito subject; refusing ambiguous session resolution.');
      throw new UnauthenticatedException();
    }

    return identities.values().next().value!;
  }
}
