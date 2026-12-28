import { Injectable } from '@nestjs/common';
import { PERMISSIONS, type RoleCode } from '@rms/shared';

import { type TenantTx } from '../../common/database/tenant-transaction.service';
import { RequestContextService } from '../../common/tenant/request-context.service';

export interface SalaryAccess {
  canView: boolean;
  canUpdate: boolean;
}

export const NO_SALARY_ACCESS: SalaryAccess = { canView: false, canUpdate: false };

interface SalaryPermissionRow {
  panel_can_view_salary: boolean;
  panel_can_update_salary: boolean;
  hr_can_view_salary: boolean;
  hr_can_update_salary: boolean;
  recruiter_can_view_salary: boolean;
  recruiter_can_update_salary: boolean;
  is_assigned_panel: boolean;
  is_assigned_hr: boolean;
  is_assigned_recruiter: boolean;
}

/**
 * Per-job salary visibility.
 *
 * Three conditions must ALL hold before a salary figure is serialised:
 *   1. the user holds salary.view (or salary.update)
 *   2. the user is assigned to the job in the relevant capacity
 *   3. rms.job_salary_permissions grants that capacity the right
 *
 * Company Admin is the single exception: it configures the matrix, so it is
 * never locked out by it.
 *
 * Callers must use the result to OMIT the field, not to null it. The response
 * contracts model salary as an optional key precisely so that "not permitted"
 * and "not set" are indistinguishable to a client.
 */
@Injectable()
export class SalaryAccessService {
  constructor(private readonly context: RequestContextService) {}

  async forJob(tx: TenantTx, jobRequirementId: string): Promise<SalaryAccess> {
    const principal = this.context.principal;
    if (!principal) return NO_SALARY_ACCESS;

    const holdsView = principal.permissions.has(PERMISSIONS.SALARY_VIEW);
    const holdsUpdate = principal.permissions.has(PERMISSIONS.SALARY_UPDATE);

    if (!holdsView && !holdsUpdate) return NO_SALARY_ACCESS;

    if (this.isCompanyAdmin(principal.roles)) {
      return { canView: holdsView, canUpdate: holdsUpdate };
    }

    const rows = await tx.$queryRaw<SalaryPermissionRow[]>`
      SELECT COALESCE(sp.panel_can_view_salary,       FALSE) AS panel_can_view_salary,
             COALESCE(sp.panel_can_update_salary,     FALSE) AS panel_can_update_salary,
             COALESCE(sp.hr_can_view_salary,          FALSE) AS hr_can_view_salary,
             COALESCE(sp.hr_can_update_salary,        FALSE) AS hr_can_update_salary,
             COALESCE(sp.recruiter_can_view_salary,   FALSE) AS recruiter_can_view_salary,
             COALESCE(sp.recruiter_can_update_salary, FALSE) AS recruiter_can_update_salary,
             EXISTS (SELECT 1 FROM rms.job_interview_panels p
                      WHERE p.job_requirement_id = ${jobRequirementId}::uuid
                        AND p.user_id = ${principal.userId}::uuid
                        AND p.is_deleted = FALSE)             AS is_assigned_panel,
             EXISTS (SELECT 1 FROM rms.job_hr_users h
                      WHERE h.job_requirement_id = ${jobRequirementId}::uuid
                        AND h.user_id = ${principal.userId}::uuid
                        AND h.is_deleted = FALSE)             AS is_assigned_hr,
             EXISTS (SELECT 1 FROM rms.job_recruiters r
                      WHERE r.job_requirement_id = ${jobRequirementId}::uuid
                        AND r.user_id = ${principal.userId}::uuid
                        AND r.is_deleted = FALSE)             AS is_assigned_recruiter
        FROM rms.job_requirements j
        LEFT JOIN rms.job_salary_permissions sp
               ON sp.job_requirement_id = j.id AND sp.is_deleted = FALSE
       WHERE j.id = ${jobRequirementId}::uuid
         AND j.is_deleted = FALSE
    `;

    const row = rows[0];
    if (!row) return NO_SALARY_ACCESS;

    let canView = false;
    let canUpdate = false;

    if (row.is_assigned_panel) {
      canView ||= row.panel_can_view_salary;
      canUpdate ||= row.panel_can_update_salary;
    }
    if (row.is_assigned_hr) {
      canView ||= row.hr_can_view_salary;
      canUpdate ||= row.hr_can_update_salary;
    }
    if (row.is_assigned_recruiter) {
      canView ||= row.recruiter_can_view_salary;
      canUpdate ||= row.recruiter_can_update_salary;
    }

    return {
      canView: canView && holdsView,
      // The database CHECK constraints already guarantee update implies view,
      // but the intersection is repeated here so a future data fix cannot widen
      // access silently.
      canUpdate: canUpdate && holdsUpdate && canView,
    };
  }

  /**
   * Batch form of forJob, for list endpoints.
   *
   * Deliberately delegates to forJob rather than reimplementing the rules in a
   * wider query: a second copy of this logic is exactly the kind of drift that
   * leaks salary. Pages are capped at 100 rows, and Company Admin - the common
   * case for a job list - short-circuits without touching the database at all.
   */
  async forJobs(tx: TenantTx, jobIds: string[]): Promise<Map<string, SalaryAccess>> {
    const result = new Map<string, SalaryAccess>();
    if (jobIds.length === 0) return result;

    const principal = this.context.principal;
    if (!principal) {
      for (const id of jobIds) result.set(id, NO_SALARY_ACCESS);
      return result;
    }

    if (this.isCompanyAdmin(principal.roles)) {
      const access: SalaryAccess = {
        canView: principal.permissions.has(PERMISSIONS.SALARY_VIEW),
        canUpdate: principal.permissions.has(PERMISSIONS.SALARY_UPDATE),
      };
      for (const id of jobIds) result.set(id, access);
      return result;
    }

    for (const id of jobIds) {
      result.set(id, await this.forJob(tx, id));
    }

    return result;
  }

  /** Salary access for a candidate, derived from the jobs they have applied to. */
  async forCandidate(tx: TenantTx, candidateId: string): Promise<SalaryAccess> {
    const principal = this.context.principal;
    if (!principal) return NO_SALARY_ACCESS;

    if (this.isCompanyAdmin(principal.roles)) {
      return {
        canView: principal.permissions.has(PERMISSIONS.SALARY_VIEW),
        canUpdate: principal.permissions.has(PERMISSIONS.SALARY_UPDATE),
      };
    }

    const jobs = await tx.$queryRaw<Array<{ job_requirement_id: string }>>`
      SELECT DISTINCT a.job_requirement_id
        FROM rms.candidate_job_applications a
       WHERE a.candidate_id = ${candidateId}::uuid
         AND a.tenant_id = ${principal.tenantId}::uuid
         AND a.is_deleted = FALSE
    `;

    // Access to any one of the candidate's jobs grants it for the candidate
    // record; a user with no qualifying job gets nothing.
    for (const job of jobs) {
      const access = await this.forJob(tx, job.job_requirement_id);
      if (access.canView || access.canUpdate) return access;
    }

    return NO_SALARY_ACCESS;
  }

  private isCompanyAdmin(roles: RoleCode[]): boolean {
    return roles.includes('COMPANY_ADMIN');
  }
}
