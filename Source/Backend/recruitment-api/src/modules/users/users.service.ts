import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { FEATURES, type RoleCode, type UserDetail, type UserSummary } from '@rms/shared';

import { CognitoAdminService } from '../../common/auth/cognito-admin.service';
import { PlatformPrismaService } from '../../common/database/prisma.service';
import {
  TenantTransactionService,
  type TenantTx,
} from '../../common/database/tenant-transaction.service';
import {
  ConcurrencyException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../common/errors';
import { DOMAIN_EVENTS } from '../../common/events/domain-events';
import { OutboxService } from '../../common/events/outbox.service';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { paginate, resolveSort, type PageQueryDto } from '../../common/validation';
import { AuditService } from '../audit/audit.service';
import { EntitlementService } from '../entitlements/entitlement.service';
import type {
  AssignRolesDto,
  CreateUserDto,
  SetUserEnabledDto,
  UpdateUserDto,
  UserListQueryDto,
} from './dto/user.dto';

const SORTABLE: Readonly<Record<string, string>> = {
  firstName: 'u.first_name',
  lastName: 'u.last_name',
  email: 'u.email',
  status: 'u.status',
  jobTitle: 'u.job_title',
  createdAt: 'u.created_at',
  lastLoginAt: 'u.last_login_at',
};

interface UserRow {
  id: string;
  email: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  employee_id: string | null;
  display_name: string | null;
  mobile_number: string | null;
  job_title: string | null;
  department: string | null;
  user_type: string;
  status: string;
  is_enabled: boolean;
  email_verified: boolean;
  locale: string;
  timezone: string | null;
  last_login_at: Date | null;
  invited_at: Date | null;
  activated_at: Date | null;
  created_at: Date;
  created_by: string | null;
  updated_at: Date | null;
  updated_by: string | null;
  version: number;
  role_codes: string[];
  membership_status: string | null;
  has_identity: boolean;
}

/**
 * Company Admin user management.
 *
 * Every read and write goes through TenantTransactionService and scopes user
 * records to the caller's tenant. RLS provides an additional boundary.
 *
 * Cognito is touched in two places and both are deliberate:
 *   * disabling a user updates the database FIRST, because PrincipalResolver
 *     re-reads is_enabled on every request, so API access stops immediately;
 *     the Cognito disable that kills refresh tokens follows asynchronously.
 *   * a password reset calls Cognito directly, because the admin needs to know
 *     whether the code was actually dispatched. No password is ever read,
 *     generated or stored.
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly platform: PlatformPrismaService,
    private readonly cognito: CognitoAdminService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly entitlements: EntitlementService,
    private readonly context: RequestContextService
  ) {}

  async list(query: UserListQueryDto) {
    const { column } = resolveSort(query.sortBy, SORTABLE, 'u.created_at');
    const direction = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const search = query.search ? `%${query.search}%` : null;
    const tenantId = this.context.requireTenantId();

    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRawUnsafe<UserRow[]>(
        `
        SELECT u.*, m.membership_status,
               ARRAY(
                 SELECT r.role_code FROM rms.user_roles ur
                   JOIN rms.roles r ON r.id = ur.role_id
                  WHERE ur.user_id = u.id
                    AND ur.tenant_id = u.tenant_id
                    AND ur.is_deleted = FALSE
                  ORDER BY r.sort_order
               ) AS role_codes,
               FALSE AS has_identity
          FROM rms.users u
          LEFT JOIN rms.user_tenant_memberships m
                 ON m.user_id = u.id
                AND m.tenant_id = u.tenant_id
                AND m.is_deleted = FALSE
         WHERE u.tenant_id = $1::uuid
           AND u.is_deleted = FALSE
           AND u.user_type = 'EMPLOYEE'
           AND ($2::text IS NULL OR u.status = $2::text)
           AND ($3::boolean IS NULL OR u.is_enabled = $3::boolean)
           AND ($4::text IS NULL OR EXISTS (
                 SELECT 1 FROM rms.user_roles ur
                   JOIN rms.roles r ON r.id = ur.role_id
                  WHERE ur.user_id = u.id
                    AND ur.tenant_id = u.tenant_id
                    AND ur.is_deleted = FALSE
                    AND r.role_code = $4::text))
           AND ($5::text IS NULL OR u.first_name ILIKE $5 OR u.last_name ILIKE $5 OR u.email ILIKE $5)
         ORDER BY ${column} ${direction}
         LIMIT $6 OFFSET $7
        `,
        tenantId,
        query.status ?? null,
        query.isEnabled ?? null,
        query.roleCode ?? null,
        search,
        query.take,
        query.skip
      );

      const totals = await tx.$queryRawUnsafe<Array<{ total: string }>>(
        `
        SELECT count(*)::text AS total
          FROM rms.users u
         WHERE u.tenant_id = $1::uuid
           AND u.is_deleted = FALSE
           AND u.user_type = 'EMPLOYEE'
           AND ($2::text IS NULL OR u.status = $2::text)
           AND ($3::boolean IS NULL OR u.is_enabled = $3::boolean)
           AND ($4::text IS NULL OR EXISTS (
                 SELECT 1 FROM rms.user_roles ur
                   JOIN rms.roles r ON r.id = ur.role_id
                  WHERE ur.user_id = u.id
                    AND ur.tenant_id = u.tenant_id
                    AND ur.is_deleted = FALSE
                    AND r.role_code = $4::text))
           AND ($5::text IS NULL OR u.first_name ILIKE $5 OR u.last_name ILIKE $5 OR u.email ILIKE $5)
        `,
        tenantId,
        query.status ?? null,
        query.isEnabled ?? null,
        query.roleCode ?? null,
        search
      );

      return paginate(
        rows.map((row) => this.toSummary(row)),
        Number(totals[0]?.total ?? 0),
        query as PageQueryDto
      );
    });
  }

  async getById(userId: string): Promise<UserDetail> {
    const detail = await this.transactions.run(async (tx) => {
      const row = await this.loadUser(tx, userId);
      return this.toDetail(row);
    });

    // The identity link lives on the platform connection, so it is resolved
    // after the tenant transaction rather than joined into it.
    return { ...detail, hasIdentity: await this.hasIdentity(userId) };
  }

  async create(dto: CreateUserDto): Promise<UserDetail> {
    const actorId = this.context.userId ?? null;

    const userId = await this.transactions.run(async (tx) => {
      // Counted inside the transaction so two concurrent creates cannot both
      // pass the check and overshoot the plan.
      const active = await tx.$queryRaw<Array<{ count: string }>>`
        SELECT count(*)::text AS count FROM rms.users
         WHERE is_deleted = FALSE AND user_type = 'EMPLOYEE' AND is_enabled = TRUE
      `;
      await this.entitlements.assertWithinLimit(FEATURES.MAX_USERS, Number(active[0]?.count ?? 0));

      const duplicate = await tx.$queryRaw<Array<{ taken: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM rms.users
           WHERE email_normalized = lower(btrim(${dto.email})) AND is_deleted = FALSE
        ) AS taken
      `;
      if (duplicate[0]?.taken) {
        throw new ConflictException('A user with that email already exists in your company.');
      }

      const newUserId = randomUUID();
      const tenantId = this.context.requireTenantId();

      await tx.$executeRaw`
        INSERT INTO rms.users
               (id, tenant_id, email, first_name, middle_name, last_name, employee_id, mobile_number,
                job_title, department, user_type, status, is_enabled, invited_at, created_by)
        VALUES (${newUserId}::uuid, ${tenantId}::uuid, ${dto.email},
          ${dto.firstName}, ${dto.middleName ?? null}, ${dto.lastName}, ${dto.employeeId ?? null}, ${dto.mobileNumber ?? null},
                ${dto.jobTitle ?? null}, ${dto.department ?? null},
                'EMPLOYEE', 'INVITED', TRUE, now(), ${actorId}::uuid)
      `;

      await tx.$executeRaw`
        INSERT INTO rms.user_tenant_memberships (tenant_id, user_id, membership_status, is_enabled, is_primary, created_by)
        VALUES (${tenantId}::uuid, ${newUserId}::uuid, 'ACTIVE', TRUE, TRUE, ${actorId}::uuid)
      `;

      await this.replaceRoles(tx, newUserId, dto.roleCodes, actorId);

      await tx.$executeRaw`
        INSERT INTO rms.user_status_history (tenant_id, user_id, new_status, new_is_enabled, reason, changed_by)
        VALUES (${tenantId}::uuid, ${newUserId}::uuid, 'INVITED', TRUE, 'User created', ${actorId}::uuid)
      `;

      await this.audit.record(tx, {
        action: 'user.created',
        entityType: 'user',
        entityId: newUserId,
        entityLabel: `${dto.firstName} ${dto.lastName}`,
        after: { email: dto.email, roleCodes: dto.roleCodes, jobTitle: dto.jobTitle ?? null },
      });

      await this.outbox.publish(tx, {
        eventType: DOMAIN_EVENTS.USER_INVITED,
        aggregateType: 'user',
        aggregateId: newUserId,
        payload: {
          userId: newUserId,
          roleCodes: dto.roleCodes,
          invitedByUserId: actorId,
          isCompanyAdmin: dto.roleCodes.includes('COMPANY_ADMIN'),
        },
      });

      return newUserId;
    });

    return this.getById(userId);
  }

  async update(userId: string, dto: UpdateUserDto): Promise<UserDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      const existing = await this.loadUser(tx, userId);
      const emailChanged = dto.email !== undefined && dto.email !== existing.email;

      if (emailChanged) {
        const duplicate = await tx.$queryRaw<Array<{ taken: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM rms.users
             WHERE email_normalized = lower(btrim(${dto.email}))
               AND id <> ${userId}::uuid
               AND is_deleted = FALSE
          ) AS taken
        `;
        if (duplicate[0]?.taken) {
          throw new ConflictException('A user with that email already exists in your company.');
        }
      }

      const updated = await tx.$executeRaw`
        UPDATE rms.users
           SET email         = COALESCE(${dto.email ?? null}, email),
               email_verified = CASE
                 WHEN ${dto.email ?? null} IS NOT NULL AND ${dto.email ?? null} <> email THEN FALSE
                 ELSE email_verified
               END,
               first_name    = COALESCE(${dto.firstName ?? null}, first_name),
               middle_name   = COALESCE(${dto.middleName ?? null}, middle_name),
               last_name     = COALESCE(${dto.lastName ?? null}, last_name),
               employee_id   = COALESCE(${dto.employeeId ?? null}, employee_id),
               mobile_number = COALESCE(${dto.mobileNumber ?? null}, mobile_number),
               job_title     = COALESCE(${dto.jobTitle ?? null}, job_title),
               department    = COALESCE(${dto.department ?? null}, department),
               timezone      = COALESCE(${dto.timezone ?? null}, timezone),
               updated_by    = ${actorId}::uuid
         WHERE id = ${userId}::uuid
           AND version = ${dto.version}
      `;

      if (updated === 0) throw new ConcurrencyException('user');

      const diff = this.audit.diff(existing as unknown as Record<string, unknown>, {
        email: dto.email,
        first_name: dto.firstName,
        last_name: dto.lastName,
        job_title: dto.jobTitle,
        department: dto.department,
      });

      await this.audit.record(tx, {
        action: 'user.updated',
        entityType: 'user',
        entityId: userId,
        entityLabel: `${existing.first_name} ${existing.last_name}`,
        changedFields: diff.changedFields,
        before: diff.before,
        after: diff.after,
      });

      if (emailChanged) {
        await this.outbox.publish(tx, {
          eventType: DOMAIN_EVENTS.USER_EMAIL_CHANGED,
          aggregateType: 'user',
          aggregateId: userId,
          payload: { userId },
        });
      }
    });

    return this.getById(userId);
  }

  async assignRoles(userId: string, dto: AssignRolesDto): Promise<UserDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      const existing = await this.loadUser(tx, userId);
      this.assertNotSelf(userId, 'change your own roles');

      await this.replaceRoles(tx, userId, dto.roleCodes, actorId);

      await this.audit.record(tx, {
        action: 'user.roles_changed',
        entityType: 'user',
        entityId: userId,
        entityLabel: `${existing.first_name} ${existing.last_name}`,
        isSensitiveAccess: true,
        before: { roleCodes: existing.role_codes },
        after: { roleCodes: dto.roleCodes },
      });

      await this.outbox.publish(tx, {
        eventType: DOMAIN_EVENTS.USER_ROLES_CHANGED,
        aggregateType: 'user',
        aggregateId: userId,
        payload: { userId, roleCodes: dto.roleCodes, changedByUserId: actorId },
      });
    });

    return this.getById(userId);
  }

  /**
   * Database first, Cognito second.
   *
   * PrincipalResolver reads is_enabled on every request, so committing here
   * revokes API access instantly - before the Cognito call is even attempted.
   * The Cognito disable that invalidates refresh tokens is published to the
   * outbox so a Cognito outage cannot leave a user enabled in the product.
   */
  async setEnabled(userId: string, dto: SetUserEnabledDto): Promise<UserDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      const existing = await this.loadUser(tx, userId);
      this.assertNotSelf(userId, 'disable your own account');

      if (!dto.isEnabled) {
        await this.assertNotLastCompanyAdmin(tx, userId);
      }

      await tx.$executeRaw`
        UPDATE rms.users
           SET is_enabled = ${dto.isEnabled},
               status     = ${dto.isEnabled ? 'ACTIVE' : 'DISABLED'},
               updated_by = ${actorId}::uuid
         WHERE id = ${userId}::uuid
      `;

      await tx.$executeRaw`
        UPDATE rms.user_tenant_memberships
           SET is_enabled      = ${dto.isEnabled},
               disabled_at     = ${dto.isEnabled ? null : new Date()},
               disabled_reason = ${dto.isEnabled ? null : (dto.reason ?? null)},
               updated_by      = ${actorId}::uuid
         WHERE user_id = ${userId}::uuid AND is_deleted = FALSE
      `;

      await tx.$executeRaw`
        INSERT INTO rms.user_status_history
               (tenant_id, user_id, previous_status, new_status, previous_is_enabled, new_is_enabled, reason, changed_by)
        VALUES (${this.context.requireTenantId()}::uuid, ${userId}::uuid,
                ${existing.status}, ${dto.isEnabled ? 'ACTIVE' : 'DISABLED'},
                ${existing.is_enabled}, ${dto.isEnabled}, ${dto.reason ?? null}, ${actorId}::uuid)
      `;

      await this.audit.record(tx, {
        action: dto.isEnabled ? 'user.enabled' : 'user.disabled',
        entityType: 'user',
        entityId: userId,
        entityLabel: `${existing.first_name} ${existing.last_name}`,
        isSensitiveAccess: true,
        before: { isEnabled: existing.is_enabled },
        after: { isEnabled: dto.isEnabled, reason: dto.reason ?? null },
      });

      await this.outbox.publish(tx, {
        eventType: dto.isEnabled ? DOMAIN_EVENTS.USER_ENABLED : DOMAIN_EVENTS.USER_DISABLED,
        aggregateType: 'user',
        aggregateId: userId,
        payload: { userId, isEnabled: dto.isEnabled, email: existing.email },
      });
    });

    return this.getById(userId);
  }

  async softDelete(userId: string): Promise<void> {
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      const existing = await this.loadUser(tx, userId);
      this.assertNotSelf(userId, 'delete your own account');
      await this.assertNotLastCompanyAdmin(tx, userId);
      await this.assertNoBlockingAssignments(tx, userId);

      await tx.$executeRaw`
        UPDATE rms.users
           SET is_deleted = TRUE, deleted_by = ${actorId}::uuid,
               is_enabled = FALSE, status = 'ARCHIVED'
         WHERE id = ${userId}::uuid
      `;

      await tx.$executeRaw`
        UPDATE rms.user_tenant_memberships
           SET is_deleted = TRUE, deleted_by = ${actorId}::uuid,
               membership_status = 'REVOKED', is_enabled = FALSE
         WHERE user_id = ${userId}::uuid AND is_deleted = FALSE
      `;

      await tx.$executeRaw`
        UPDATE rms.user_roles
           SET is_deleted = TRUE, deleted_by = ${actorId}::uuid
         WHERE user_id = ${userId}::uuid AND is_deleted = FALSE
      `;

      await tx.$executeRaw`
        INSERT INTO rms.user_status_history
               (tenant_id, user_id, previous_status, new_status, previous_is_enabled, new_is_enabled, reason, changed_by)
        VALUES (${this.context.requireTenantId()}::uuid, ${userId}::uuid,
                ${existing.status}, 'ARCHIVED', ${existing.is_enabled}, FALSE,
                'User deleted', ${actorId}::uuid)
      `;

      await this.audit.record(tx, {
        action: 'user.soft_deleted',
        entityType: 'user',
        entityId: userId,
        entityLabel: `${existing.first_name} ${existing.last_name}`,
        isSensitiveAccess: true,
      });

      await this.outbox.publish(tx, {
        eventType: DOMAIN_EVENTS.USER_DISABLED,
        aggregateType: 'user',
        aggregateId: userId,
        payload: { userId, isEnabled: false, email: existing.email, deleted: true },
      });
    });
  }

  /**
   * Admin-initiated password reset.
   *
   * Calls Cognito's administrative reset, which delivers the verification code
   * to the user directly. This API never sees, generates, stores or returns a
   * password or a code - only the metadata of the attempt is recorded.
   */
  async initiatePasswordReset(userId: string): Promise<{ requestedAt: string }> {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    const target = await this.transactions.run(async (tx) => {
      const existing = await this.loadUser(tx, userId);

      if (!existing.is_enabled || existing.status === 'ARCHIVED') {
        throw new ForbiddenException('Enable the account before resetting its password.');
      }

      await tx.$executeRaw`
        INSERT INTO rms.password_reset_audit
               (tenant_id, user_id, initiated_by, initiation_channel, cognito_outcome,
                source_ip_hash, user_agent_hash, correlation_id)
        VALUES (${tenantId}::uuid, ${userId}::uuid, ${actorId}::uuid, 'ADMIN_INITIATED', 'REQUESTED',
                ${this.context.get()?.sourceIpHash ?? null}, ${this.context.get()?.userAgentHash ?? null},
                ${this.context.correlationId})
      `;

      await this.audit.record(tx, {
        action: 'user.password_reset_requested',
        entityType: 'user',
        entityId: userId,
        entityLabel: `${existing.first_name} ${existing.last_name}`,
        isSensitiveAccess: true,
      });

      return existing;
    });

    const identityRows = await this.platform.client.$queryRaw<Array<{ cognito_username: string | null }>>`
      SELECT cognito_username
        FROM rms.cognito_identity_links
       WHERE user_id = ${userId}::uuid
         AND tenant_id = ${tenantId}::uuid
         AND is_active = TRUE
       ORDER BY created_at DESC
       LIMIT 1
    `;
    const cognitoUsername = identityRows[0]?.cognito_username;
    if (!cognitoUsername) {
      await this.recordResetOutcome(tenantId, userId, actorId, 'FAILED', 'IDENTITY_NOT_PROVISIONED');
      throw new ConflictException('This user does not have a provisioned Cognito identity yet.');
    }

    // Outside the transaction: the admin needs to know whether Cognito actually
    // accepted the request, and the audit row above already records the attempt.
    try {
      await this.cognito.initiatePasswordReset(cognitoUsername);
      await this.recordResetOutcome(tenantId, userId, actorId, 'DELIVERED', null);
    } catch (error) {
      const failure = error instanceof Error ? error.name : 'UNKNOWN';
      await this.recordResetOutcome(tenantId, userId, actorId, 'FAILED', failure);
      this.logger.error(`Password reset failed for user ${userId}: ${failure}`);
      throw error;
    }

    return { requestedAt: new Date().toISOString() };
  }

  // ---------------------------------------------------------------------------
  // helpers
  // ---------------------------------------------------------------------------

  private async replaceRoles(
    tx: TenantTx,
    userId: string,
    roleCodes: RoleCode[],
    actorId: string | null
  ): Promise<void> {
    const tenantId = this.context.requireTenantId();

    await tx.$executeRaw`
      UPDATE rms.user_roles
         SET is_deleted = TRUE, deleted_by = ${actorId}::uuid
       WHERE user_id = ${userId}::uuid
         AND is_deleted = FALSE
         AND role_id NOT IN (SELECT id FROM rms.roles WHERE role_code = ANY(${roleCodes}::text[]))
    `;

    await tx.$executeRaw`
      INSERT INTO rms.user_roles (tenant_id, user_id, role_id, assigned_by, created_by)
      SELECT ${tenantId}::uuid, ${userId}::uuid, r.id, ${actorId}::uuid, ${actorId}::uuid
        FROM rms.roles r
       WHERE r.role_code = ANY(${roleCodes}::text[])
         AND r.scope = 'TENANT'
         AND r.is_assignable = TRUE
         AND NOT EXISTS (
               SELECT 1 FROM rms.user_roles ur
                WHERE ur.user_id = ${userId}::uuid
                  AND ur.role_id = r.id
                  AND ur.is_deleted = FALSE)
    `;

    // A mismatch means a role code survived DTO validation but is not
    // assignable - fail rather than silently granting fewer roles than asked.
    const assigned = await tx.$queryRaw<Array<{ count: string }>>`
      SELECT count(*)::text AS count
        FROM rms.user_roles ur
        JOIN rms.roles r ON r.id = ur.role_id
       WHERE ur.user_id = ${userId}::uuid AND ur.is_deleted = FALSE
         AND r.role_code = ANY(${roleCodes}::text[])
    `;

    if (Number(assigned[0]?.count ?? 0) !== roleCodes.length) {
      throw new ConflictException('One or more selected roles are not available.');
    }
  }

  private async loadUser(tx: TenantTx, userId: string): Promise<UserRow> {
    const tenantId = this.context.requireTenantId();
    const rows = await tx.$queryRaw<UserRow[]>`
      SELECT u.*, m.membership_status,
             ARRAY(
               SELECT r.role_code FROM rms.user_roles ur
                 JOIN rms.roles r ON r.id = ur.role_id
                WHERE ur.user_id = u.id
                  AND ur.tenant_id = u.tenant_id
                  AND ur.is_deleted = FALSE
                ORDER BY r.sort_order
             ) AS role_codes,
             FALSE AS has_identity
        FROM rms.users u
        LEFT JOIN rms.user_tenant_memberships m
               ON m.user_id = u.id
              AND m.tenant_id = u.tenant_id
              AND m.is_deleted = FALSE
       WHERE u.id = ${userId}::uuid
         AND u.tenant_id = ${tenantId}::uuid
         AND u.is_deleted = FALSE
         AND u.user_type = 'EMPLOYEE'
    `;

    const row = rows[0];
    if (!row) throw new NotFoundException('User');
    return row;
  }

  private assertNotSelf(userId: string, action: string): void {
    if (this.context.userId === userId) {
      throw new ForbiddenException(`You cannot ${action}.`);
    }
  }

  /** Prevents a company locking itself out of its own administration. */
  private async assertNotLastCompanyAdmin(tx: TenantTx, userId: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ remaining: string }>>`
      SELECT count(*)::text AS remaining
        FROM rms.users u
        JOIN rms.user_roles ur ON ur.user_id = u.id AND ur.is_deleted = FALSE
        JOIN rms.roles r ON r.id = ur.role_id AND r.role_code = 'COMPANY_ADMIN'
       WHERE u.is_deleted = FALSE
         AND u.is_enabled = TRUE
         AND u.id <> ${userId}::uuid
    `;

    if (Number(rows[0]?.remaining ?? 0) === 0) {
      throw new ConflictException(
        'This is the last enabled Company Admin. Assign the role to someone else first.'
      );
    }
  }

  /** Refuses to orphan work that still names this user. */
  private async assertNoBlockingAssignments(tx: TenantTx, userId: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ open_interviews: string; pending_evaluations: string }>>`
      SELECT
        (SELECT count(*)::text FROM rms.interviews i
           JOIN rms.job_interview_panels p ON p.job_requirement_id = i.job_requirement_id AND p.is_deleted = FALSE
          WHERE p.user_id = ${userId}::uuid
            AND i.is_deleted = FALSE
            AND i.interview_status IN ('INVITED','IN_PROGRESS','SUBMITTED')) AS open_interviews,
        (SELECT count(*)::text FROM rms.candidate_evaluations e
          WHERE e.evaluator_user_id = ${userId}::uuid
            AND e.evaluation_status = 'IN_PROGRESS') AS pending_evaluations
    `;

    const openInterviews = Number(rows[0]?.open_interviews ?? 0);
    const pendingEvaluations = Number(rows[0]?.pending_evaluations ?? 0);

    if (openInterviews > 0 || pendingEvaluations > 0) {
      throw new ConflictException(
        'This user still has in-flight interviews or evaluations. Reassign them before deleting the account.'
      );
    }
  }

  private async hasIdentity(userId: string): Promise<boolean> {
    const tenantId = this.context.requireTenantId();
    const rows = await this.platform.client.$queryRaw<Array<{ linked: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM rms.cognito_identity_links
         WHERE user_id = ${userId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_active = TRUE
      ) AS linked
    `;
    return rows[0]?.linked ?? false;
  }

  private async recordResetOutcome(
    tenantId: string,
    userId: string,
    actorId: string | null,
    outcome: 'DELIVERED' | 'FAILED',
    failureCode: string | null
  ): Promise<void> {
    await this.transactions.runForTenant(tenantId, async (tx) => {
      await tx.$executeRaw`
        INSERT INTO rms.password_reset_audit
               (tenant_id, user_id, initiated_by, initiation_channel, cognito_outcome, failure_code, correlation_id)
        VALUES (${tenantId}::uuid, ${userId}::uuid, ${actorId}::uuid, 'ADMIN_INITIATED',
                ${outcome}, ${failureCode}, ${this.context.correlationId})
      `;
    });
  }

  private toSummary(row: UserRow): UserSummary {
    return {
      id: row.id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      employeeId: row.employee_id,
      displayName: row.display_name ?? `${row.first_name} ${row.last_name}`.trim(),
      jobTitle: row.job_title,
      department: row.department,
      userType: row.user_type as UserSummary['userType'],
      status: row.status as UserSummary['status'],
      isEnabled: row.is_enabled,
      emailVerified: row.email_verified,
      roles: row.role_codes as RoleCode[],
      lastLoginAt: row.last_login_at?.toISOString() ?? null,
      avatarUrl: null,
    };
  }

  private toDetail(row: UserRow): UserDetail {
    return {
      ...this.toSummary(row),
      middleName: row.middle_name,
      employeeId: row.employee_id,
      mobileNumber: row.mobile_number,
      locale: row.locale,
      timezone: row.timezone,
      membershipStatus: (row.membership_status ?? 'REVOKED') as UserDetail['membershipStatus'],
      invitedAt: row.invited_at?.toISOString() ?? null,
      activatedAt: row.activated_at?.toISOString() ?? null,
      hasIdentity: row.has_identity,
      createdAt: row.created_at.toISOString(),
      createdBy: row.created_by,
      updatedAt: row.updated_at?.toISOString() ?? null,
      updatedBy: row.updated_by,
      version: row.version,
    };
  }
}
