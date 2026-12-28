import { Injectable } from '@nestjs/common';
import { ASSIGNMENT_SCOPED_PERMISSIONS, type PermissionCode, type RoleCode } from '@rms/shared';

import { type TenantTx } from '../../common/database/tenant-transaction.service';
import { ForbiddenException, NotFoundException } from '../../common/errors';
import { RequestContextService } from '../../common/tenant/request-context.service';

/**
 * Object-level authorization.
 *
 * PermissionGuard answers "may this user do this KIND of thing". This service
 * answers "on THIS record", which is the half that prevents broken object level
 * authorization. Every read or write of a job, candidate, application or
 * interview routes through one of these asserts.
 *
 * A failure raises 404, not 403, so a caller cannot use the difference to
 * discover that a record exists in another part of the company or another
 * tenant.
 */
@Injectable()
export class ResourcePolicyService {
  constructor(private readonly context: RequestContextService) {}

  private get principal() {
    const principal = this.context.principal;
    if (!principal) throw new ForbiddenException();
    return principal;
  }

  /** Company Admin sees everything inside its own tenant. */
  private isTenantWide(roles: RoleCode[]): boolean {
    return roles.includes('COMPANY_ADMIN');
  }

  /** True when the permission only matters in combination with an assignment. */
  static requiresAssignment(permission: PermissionCode): boolean {
    return ASSIGNMENT_SCOPED_PERMISSIONS.has(permission);
  }

  async assertJobAccess(tx: TenantTx, jobRequirementId: string): Promise<void> {
    const principal = this.principal;
    if (this.isTenantWide(principal.roles)) {
      await this.assertJobExists(tx, jobRequirementId);
      return;
    }

    const rows = await tx.$queryRaw<Array<{ assigned: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM rms.job_recruiters       x WHERE x.tenant_id = ${principal.tenantId}::uuid AND x.job_requirement_id = ${jobRequirementId}::uuid AND x.user_id = ${principal.userId}::uuid AND x.is_deleted = FALSE
        UNION ALL
        SELECT 1 FROM rms.job_interview_panels x WHERE x.tenant_id = ${principal.tenantId}::uuid AND x.job_requirement_id = ${jobRequirementId}::uuid AND x.user_id = ${principal.userId}::uuid AND x.is_deleted = FALSE
        UNION ALL
        SELECT 1 FROM rms.job_hr_users         x WHERE x.tenant_id = ${principal.tenantId}::uuid AND x.job_requirement_id = ${jobRequirementId}::uuid AND x.user_id = ${principal.userId}::uuid AND x.is_deleted = FALSE
        UNION ALL
        SELECT 1 FROM rms.job_requirements     j WHERE j.tenant_id = ${principal.tenantId}::uuid AND j.id = ${jobRequirementId}::uuid AND j.hiring_manager_user_id = ${principal.userId}::uuid AND j.is_deleted = FALSE
      ) AS assigned
    `;

    if (!rows[0]?.assigned) {
      throw new NotFoundException('Job', { jobRequirementId, userId: principal.userId });
    }
  }

  /**
   * A candidate is reachable when the caller owns the record or is assigned to
   * any job the candidate has applied to.
   */
  async assertCandidateAccess(tx: TenantTx, candidateId: string): Promise<void> {
    const principal = this.principal;
    if (this.isTenantWide(principal.roles)) {
      await this.assertCandidateExists(tx, candidateId);
      return;
    }

    const rows = await tx.$queryRaw<Array<{ permitted: boolean }>>`
      SELECT EXISTS (
        SELECT 1
          FROM rms.candidates c
         WHERE c.id = ${candidateId}::uuid
           AND c.tenant_id = ${principal.tenantId}::uuid
           AND c.is_deleted = FALSE
           AND (
                c.owner_user_id = ${principal.userId}::uuid
             OR EXISTS (
                  SELECT 1
                    FROM rms.candidate_job_applications a
                   WHERE a.candidate_id = c.id
                     AND a.tenant_id = c.tenant_id
                     AND a.is_deleted = FALSE
                     AND (
                          a.assigned_recruiter_user_id = ${principal.userId}::uuid
                       OR a.assigned_hr_user_id        = ${principal.userId}::uuid
                       OR EXISTS (SELECT 1 FROM rms.job_recruiters       r WHERE r.tenant_id = c.tenant_id AND r.job_requirement_id = a.job_requirement_id AND r.user_id = ${principal.userId}::uuid AND r.is_deleted = FALSE)
                       OR EXISTS (SELECT 1 FROM rms.job_interview_panels p WHERE p.tenant_id = c.tenant_id AND p.job_requirement_id = a.job_requirement_id AND p.user_id = ${principal.userId}::uuid AND p.is_deleted = FALSE)
                       OR EXISTS (SELECT 1 FROM rms.job_hr_users         h WHERE h.tenant_id = c.tenant_id AND h.job_requirement_id = a.job_requirement_id AND h.user_id = ${principal.userId}::uuid AND h.is_deleted = FALSE)
                     )
                )
           )
      ) AS permitted
    `;

    if (!rows[0]?.permitted) {
      throw new NotFoundException('Candidate', { candidateId, userId: principal.userId });
    }
  }

  async assertApplicationAccess(tx: TenantTx, applicationId: string): Promise<void> {
    const principal = this.principal;
    if (this.isTenantWide(principal.roles)) {
      await this.assertApplicationExists(tx, applicationId);
      return;
    }

    const rows = await tx.$queryRaw<Array<{ permitted: boolean }>>`
      SELECT EXISTS (
        SELECT 1
          FROM rms.candidate_job_applications a
         WHERE a.id = ${applicationId}::uuid
           AND a.tenant_id = ${principal.tenantId}::uuid
           AND a.is_deleted = FALSE
           AND (
                a.assigned_recruiter_user_id = ${principal.userId}::uuid
             OR a.assigned_hr_user_id        = ${principal.userId}::uuid
             OR EXISTS (SELECT 1 FROM rms.job_recruiters       r WHERE r.tenant_id = a.tenant_id AND r.job_requirement_id = a.job_requirement_id AND r.user_id = ${principal.userId}::uuid AND r.is_deleted = FALSE)
             OR EXISTS (SELECT 1 FROM rms.job_interview_panels p WHERE p.tenant_id = a.tenant_id AND p.job_requirement_id = a.job_requirement_id AND p.user_id = ${principal.userId}::uuid AND p.is_deleted = FALSE)
             OR EXISTS (SELECT 1 FROM rms.job_hr_users         h WHERE h.tenant_id = a.tenant_id AND h.job_requirement_id = a.job_requirement_id AND h.user_id = ${principal.userId}::uuid AND h.is_deleted = FALSE)
           )
      ) AS permitted
    `;

    if (!rows[0]?.permitted) {
      throw new NotFoundException('Application', { applicationId, userId: principal.userId });
    }
  }

  /**
   * Reviewing an interview requires panel membership on the job, not merely
   * access to the candidate - an unassigned panel member must not be able to
   * read another panel's answers.
   */
  async assertInterviewReviewAccess(tx: TenantTx, interviewId: string): Promise<void> {
    const principal = this.principal;
    if (this.isTenantWide(principal.roles)) {
      await this.assertInterviewExists(tx, interviewId);
      return;
    }

    const rows = await tx.$queryRaw<Array<{ permitted: boolean }>>`
      SELECT EXISTS (
        SELECT 1
          FROM rms.interviews i
         WHERE i.id = ${interviewId}::uuid
           AND i.is_deleted = FALSE
           AND (
                EXISTS (SELECT 1 FROM rms.job_interview_panels p WHERE p.job_requirement_id = i.job_requirement_id AND p.user_id = ${principal.userId}::uuid AND p.is_deleted = FALSE)
             OR EXISTS (SELECT 1 FROM rms.job_hr_users         h WHERE h.job_requirement_id = i.job_requirement_id AND h.user_id = ${principal.userId}::uuid AND h.is_deleted = FALSE)
           )
      ) AS permitted
    `;

    if (!rows[0]?.permitted) {
      throw new NotFoundException('Interview', { interviewId, userId: principal.userId });
    }
  }

  /** Evaluating is stricter than reviewing: panel membership only. */
  async assertInterviewEvaluateAccess(tx: TenantTx, interviewId: string): Promise<void> {
    const principal = this.principal;

    const rows = await tx.$queryRaw<Array<{ permitted: boolean }>>`
      SELECT EXISTS (
        SELECT 1
          FROM rms.interviews i
          JOIN rms.job_interview_panels p
            ON p.job_requirement_id = i.job_requirement_id
           AND p.user_id = ${principal.userId}::uuid
           AND p.is_deleted = FALSE
         WHERE i.id = ${interviewId}::uuid
           AND i.is_deleted = FALSE
      ) AS permitted
    `;

    if (!rows[0]?.permitted) {
      throw new NotFoundException('Interview', { interviewId, userId: principal.userId });
    }
  }

  /** Ensures assigned users belong to the same tenant and hold a suitable role. */
  async assertAssignableUsers(
    tx: TenantTx,
    userIds: string[],
    requiredRole: RoleCode
  ): Promise<void> {
    if (userIds.length === 0) return;

    const rows = await tx.$queryRaw<Array<{ user_id: string }>>`
      SELECT u.id AS user_id
        FROM rms.users u
        JOIN rms.user_roles ur ON ur.user_id = u.id AND ur.tenant_id = u.tenant_id AND ur.is_deleted = FALSE
        JOIN rms.roles r       ON r.id = ur.role_id AND r.role_code = ${requiredRole}
       WHERE u.id = ANY(${userIds}::uuid[])
         AND u.tenant_id = ${this.context.requireTenantId()}::uuid
         AND u.is_deleted = FALSE
         AND u.is_enabled = TRUE
       AND (ur.expires_at IS NULL OR ur.expires_at > now())
    `;

    const found = new Set(rows.map((row) => row.user_id));
    const invalid = userIds.filter((id) => !found.has(id));

    if (invalid.length > 0) {
      // The tenant predicate prevents selecting a foreign-tenant user; this
      // catches the "right tenant, wrong role or disabled" case.
      throw new ForbiddenException(
        `One or more selected users are not available as ${requiredRole.replace('_', ' ').toLowerCase()}.`,
        { invalidUserIds: invalid, requiredRole }
      );
    }
  }

  private async assertJobExists(tx: TenantTx, id: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ found: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM rms.job_requirements
         WHERE id = ${id}::uuid
           AND tenant_id = ${this.context.requireTenantId()}::uuid
           AND is_deleted = FALSE
      ) AS found
    `;
    if (!rows[0]?.found) throw new NotFoundException('Job');
  }

  private async assertCandidateExists(tx: TenantTx, id: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ found: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM rms.candidates
         WHERE id = ${id}::uuid
           AND tenant_id = ${this.context.requireTenantId()}::uuid
           AND is_deleted = FALSE
      ) AS found
    `;
    if (!rows[0]?.found) throw new NotFoundException('Candidate');
  }

  private async assertApplicationExists(tx: TenantTx, id: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ found: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM rms.candidate_job_applications
         WHERE id = ${id}::uuid
           AND tenant_id = ${this.context.requireTenantId()}::uuid
           AND is_deleted = FALSE
      ) AS found
    `;
    if (!rows[0]?.found) throw new NotFoundException('Application');
  }

  private async assertInterviewExists(tx: TenantTx, id: string): Promise<void> {
    const rows = await tx.$queryRaw<Array<{ found: boolean }>>`
      SELECT EXISTS (SELECT 1 FROM rms.interviews WHERE id = ${id}::uuid AND is_deleted = FALSE) AS found
    `;
    if (!rows[0]?.found) throw new NotFoundException('Interview');
  }
}
