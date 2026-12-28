import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import {
  FEATURES,
  PERMISSIONS,
  type JobDetail,
  type JobStatus,
  type JobSummary,
  type SalaryPeriod,
} from '@rms/shared';

import {
  TenantTransactionService,
  type TenantTx,
} from '../../common/database/tenant-transaction.service';
import {
  ConcurrencyException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationException,
} from '../../common/errors';
import { DOMAIN_EVENTS } from '../../common/events/domain-events';
import { OutboxService } from '../../common/events/outbox.service';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { paginate, resolveSort, type PageQueryDto } from '../../common/validation';
import { AuditService } from '../audit/audit.service';
import { ResourcePolicyService } from '../authorization/resource-policy.service';
import { SalaryAccessService, type SalaryAccess } from '../authorization/salary-access.service';
import { EntitlementService } from '../entitlements/entitlement.service';
import type {
  ChangeJobStatusDto,
  CreateJobDto,
  JobListQueryDto,
  JobSalaryPermissionsDto,
  UpdateJobDto,
} from './dto/job.dto';

const SORTABLE: Readonly<Record<string, string>> = {
  jobTitle: 'j.job_title',
  jobReferenceNumber: 'j.job_reference_number',
  jobStatus: 'j.job_status',
  department: 'j.department',
  openingDate: 'j.opening_date',
  closingDate: 'j.closing_date',
  createdAt: 'j.created_at',
  updatedAt: 'j.updated_at',
};

/**
 * Statuses that consume a MAX_ACTIVE_JOBS seat and that candidates may reach.
 * ON_HOLD still occupies a seat: the requirement has not been given up, it is
 * merely paused, and releasing the seat would let a company park jobs on hold
 * to slip past its plan limit.
 */
const ACTIVE_STATUSES: readonly JobStatus[] = ['OPEN', 'ON_HOLD'];

/**
 * Permitted job status transitions.
 *
 * A closed or cancelled job is terminal. Reopening would silently resurrect the
 * interview links and applications that were closed with it, so the product
 * requires a new requirement instead.
 */
const TRANSITIONS: Readonly<Record<JobStatus, readonly JobStatus[]>> = {
  DRAFT: ['OPEN', 'CANCELLED'],
  OPEN: ['ON_HOLD', 'FILLED', 'CLOSED', 'CANCELLED'],
  ON_HOLD: ['OPEN', 'CLOSED', 'CANCELLED'],
  // All positions are taken, but an offer can still fall through, so FILLED is
  // reversible where CLOSED and CANCELLED are not.
  FILLED: ['OPEN', 'CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

interface JobRow {
  id: string;
  job_reference_number: string;
  job_title: string;
  department: string | null;
  technology_entry_id: string | null;
  technology_name: string | null;
  experience_level_entry_id: string | null;
  employment_type: string;
  work_mode: string;
  job_status: string;
  min_experience_years: unknown;
  max_experience_years: unknown;
  description: string;
  responsibilities: string | null;
  qualifications: string | null;
  location_city: string | null;
  location_state: string | null;
  location_country_code: string | null;
  number_of_positions: number;
  positions_filled: number;
  min_salary: unknown;
  max_salary: unknown;
  salary_currency_code: string | null;
  salary_period: string;
  opening_date: Date | null;
  closing_date: Date | null;
  published_at: Date | null;
  closed_at: Date | null;
  hiring_manager_user_id: string | null;
  default_question_set_version_id: string | null;
  application_count: string;
  created_at: Date;
  created_by: string | null;
  updated_at: Date | null;
  updated_by: string | null;
  version: number;
  recruiters?: Array<{
    userId: string;
    displayName: string;
    email: string;
    isPrimary: boolean;
  }>;
}

interface AssignmentRow {
  user_id: string;
  display_name: string | null;
  first_name: string;
  last_name: string;
  email: string;
  is_primary: boolean;
  panel_round: number | null;
}

interface SkillRow {
  id: string;
  skill_name: string;
  is_mandatory: boolean;
  min_years: unknown;
  weight: number;
}

interface SalaryPermissionRow {
  panel_can_view_salary: boolean;
  panel_can_update_salary: boolean;
  hr_can_view_salary: boolean;
  hr_can_update_salary: boolean;
  recruiter_can_view_salary: boolean;
  recruiter_can_update_salary: boolean;
}

const DEFAULT_SALARY_PERMISSIONS: SalaryPermissionRow = {
  panel_can_view_salary: false,
  panel_can_update_salary: false,
  hr_can_view_salary: true,
  hr_can_update_salary: false,
  recruiter_can_view_salary: false,
  recruiter_can_update_salary: false,
};

/**
 * Job requirement management.
 *
 * Three protections run on every path:
 *   * RLS, via TenantTransactionService, confines all rows to one company.
 *   * ResourcePolicyService narrows that to the records this particular user is
 *     assigned to, answering 404 rather than 403 so ids cannot be probed.
 *   * SalaryAccessService decides, per job, whether the salary band is even
 *     serialised. The contract models it as an optional key, so "not permitted"
 *     and "not recorded" are indistinguishable on the wire.
 */
@Injectable()
export class JobsService {
  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly policy: ResourcePolicyService,
    private readonly salary: SalaryAccessService,
    private readonly entitlements: EntitlementService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly context: RequestContextService
  ) {}

  async listAssignableRecruiters() {
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<{
        user_id: string;
        display_name: string | null;
        first_name: string;
        last_name: string;
        email: string;
      }>>`
        SELECT u.id AS user_id, u.display_name, u.first_name, u.last_name, u.email
          FROM rms.users u
         WHERE u.is_deleted = FALSE
           AND u.is_enabled = TRUE
           AND EXISTS (
             SELECT 1
               FROM rms.user_roles ur
               JOIN rms.roles r ON r.id = ur.role_id
              WHERE ur.user_id = u.id
                AND ur.tenant_id = u.tenant_id
                AND ur.is_deleted = FALSE
                AND (ur.expires_at IS NULL OR ur.expires_at > now())
                AND r.role_code = 'RECRUITER'
           )
         ORDER BY u.first_name, u.last_name, u.email
      `;

      return rows.map((row) => ({
        userId: row.user_id,
        displayName: row.display_name ?? `${row.first_name} ${row.last_name}`,
        email: row.email,
      }));
    });
  }

  async list(query: JobListQueryDto) {
    const { column } = resolveSort(query.sortBy, SORTABLE, 'j.created_at');
    const direction = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const search = query.search ? `%${query.search}%` : null;
    const principal = this.context.principal;
    const scopeToMe = query.assignedToMe === true || !this.isTenantWide();
    const viewerId = scopeToMe ? (principal?.userId ?? null) : null;

    return this.transactions.run(async (tx) => {
      const filter = `
         WHERE j.is_deleted = FALSE
           AND ($1::text IS NULL OR j.job_status = $1::text)
           AND ($2::text IS NULL OR j.work_mode  = $2::text)
           AND ($3::uuid IS NULL OR j.technology_entry_id = $3::uuid)
           AND ($4::text IS NULL OR j.job_title ILIKE $4 OR j.job_reference_number ILIKE $4
                OR j.department ILIKE $4)
           AND ($5::uuid IS NULL OR j.hiring_manager_user_id = $5::uuid
                OR EXISTS (SELECT 1 FROM rms.job_recruiters       x WHERE x.job_requirement_id = j.id AND x.user_id = $5::uuid AND x.is_deleted = FALSE)
                OR EXISTS (SELECT 1 FROM rms.job_interview_panels x WHERE x.job_requirement_id = j.id AND x.user_id = $5::uuid AND x.is_deleted = FALSE)
                OR EXISTS (SELECT 1 FROM rms.job_hr_users         x WHERE x.job_requirement_id = j.id AND x.user_id = $5::uuid AND x.is_deleted = FALSE))
      `;

      const rows = await tx.$queryRawUnsafe<JobRow[]>(
        `
        SELECT j.id,
               j.job_reference_number,
               j.job_title,
               j.department,
               j.technology_entry_id,
               le.display_name AS technology_name,
               j.experience_level_entry_id,
               j.employment_type,
               j.work_mode,
               j.job_status,
               j.min_experience_years,
               j.max_experience_years,
               j.description,
               j.responsibilities,
               j.qualifications,
               j.location_city,
               j.location_state,
               j.location_country_code,
               j.number_of_positions,
               j.positions_filled,
               j.min_salary,
               j.max_salary,
               j.salary_currency_code,
               j.salary_period,
               j.opening_date,
               j.closing_date,
               j.published_at,
               j.closed_at,
               j.hiring_manager_user_id,
               j.default_question_set_version_id,
               j.created_at,
               j.created_by,
               j.updated_at,
               j.updated_by,
               j.version,
               (SELECT count(*)::text FROM rms.candidate_job_applications a
                 WHERE a.job_requirement_id = j.id AND a.is_deleted = FALSE) AS application_count,
               (SELECT COALESCE(
                         jsonb_agg(jsonb_build_object(
                           'userId', jr.user_id,
                           'displayName', COALESCE(u.display_name, concat_ws(' ', u.first_name, u.last_name)),
                           'email', u.email,
                           'isPrimary', jr.is_primary
                         ) ORDER BY jr.is_primary DESC, u.first_name, u.last_name),
                         '[]'::jsonb
                       )
                  FROM rms.job_recruiters jr
                  JOIN rms.users u ON u.id = jr.user_id AND u.is_deleted = FALSE
                 WHERE jr.job_requirement_id = j.id AND jr.is_deleted = FALSE
               ) AS recruiters
          FROM rms.job_requirements j
          LEFT JOIN rms.lookup_entries le ON le.id = j.technology_entry_id
          ${filter}
         ORDER BY ${column} ${direction}
         LIMIT $6 OFFSET $7
        `,
        query.jobStatus ?? null,
        query.workMode ?? null,
        query.technologyEntryId ?? null,
        search,
        viewerId,
        query.take,
        query.skip
      );

      const totals = await tx.$queryRawUnsafe<Array<{ total: string }>>(
        `SELECT count(*)::text AS total FROM rms.job_requirements j ${filter}`,
        query.jobStatus ?? null,
        query.workMode ?? null,
        query.technologyEntryId ?? null,
        search,
        viewerId
      );

      const access = await this.salary.forJobs(
        tx,
        rows.map((row) => row.id)
      );

      return paginate(
        rows.map((row) =>
          this.toSummary(row, access.get(row.id) ?? { canView: false, canUpdate: false })
        ),
        Number(totals[0]?.total ?? 0),
        query as PageQueryDto
      );
    });
  }

  async getById(jobId: string): Promise<JobDetail> {
    return this.transactions.run(async (tx) => {
      await this.policy.assertJobAccess(tx, jobId);
      return this.loadDetail(tx, jobId);
    });
  }

  async create(dto: CreateJobDto): Promise<JobDetail> {
    this.assertSalaryPayloadPermitted(dto);
    this.assertDateOrder(dto);

    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    const jobId = await this.transactions.run(async (tx) => {
      await this.assertAssignmentsValid(tx, dto);

      const newJobId = randomUUID();
      const canSetSalary = await this.canConfigureSalaryOnCreate();

      await tx.$executeRaw`
        INSERT INTO rms.job_requirements
               (id, tenant_id, job_reference_number, job_title, department,
                technology_entry_id, experience_level_entry_id, employment_type, work_mode,
                job_status, min_experience_years, max_experience_years, description,
                responsibilities, qualifications, location_city, location_state,
                location_country_code, number_of_positions, min_salary, max_salary,
                salary_currency_code, salary_period, opening_date, closing_date,
                hiring_manager_user_id, created_by)
        VALUES (${newJobId}::uuid, ${tenantId}::uuid,
                app.next_reference_number('JOB', ${tenantId}::uuid),
                ${dto.jobTitle}, ${dto.department ?? null},
                ${dto.technologyEntryId ?? null}::uuid, ${dto.experienceLevelEntryId ?? null}::uuid,
                ${dto.employmentType}, ${dto.workMode}, 'DRAFT',
                ${dto.minExperienceYears}, ${dto.maxExperienceYears ?? null},
                ${dto.description}, ${dto.responsibilities ?? null}, ${dto.qualifications ?? null},
                ${dto.locationCity ?? null}, ${dto.locationState ?? null},
                ${dto.locationCountryCode ?? null},
                ${dto.numberOfPositions},
                ${canSetSalary ? (dto.minSalary ?? null) : null},
                ${canSetSalary ? (dto.maxSalary ?? null) : null},
                ${canSetSalary ? (dto.salaryCurrencyCode ?? null) : null},
                ${dto.salaryPeriod ?? 'ANNUAL'},
                ${dto.openingDate ?? null}::date, ${dto.closingDate ?? null}::date,
                ${dto.hiringManagerUserId ?? null}::uuid, ${actorId}::uuid)
      `;

      await this.replaceSkills(tx, newJobId, dto.requiredSkills ?? [], actorId);
      await this.replaceAssignments(tx, newJobId, dto, actorId);
      await this.writeSalaryPermissions(tx, newJobId, dto.salaryPermissions, actorId, true);

      await this.audit.record(tx, {
        action: 'job.created',
        entityType: 'job_requirement',
        entityId: newJobId,
        entityLabel: dto.jobTitle,
        after: {
          jobTitle: dto.jobTitle,
          employmentType: dto.employmentType,
          workMode: dto.workMode,
          numberOfPositions: dto.numberOfPositions,
          minSalary: canSetSalary ? (dto.minSalary ?? null) : null,
          maxSalary: canSetSalary ? (dto.maxSalary ?? null) : null,
        },
      });

      return newJobId;
    });

    return this.getById(jobId);
  }

  async update(jobId: string, dto: UpdateJobDto): Promise<JobDetail> {
    this.assertDateOrder(dto);

    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      await this.policy.assertJobAccess(tx, jobId);
      await this.assertAssignmentsValid(tx, dto);

      const existing = await this.loadJobRow(tx, jobId);
      const access = await this.salary.forJob(tx, jobId);

      // A caller without salary.update must not be able to change the band by
      // posting it back. Comparing against the stored values means an untouched
      // round-trip is accepted while an actual edit is rejected outright.
      const salaryChanged =
        !numbersEqual(dto.minSalary, existing.min_salary) ||
        !numbersEqual(dto.maxSalary, existing.max_salary) ||
        (dto.salaryCurrencyCode ?? null) !== (existing.salary_currency_code ?? null);

      if (salaryChanged && !access.canUpdate) {
        throw new ForbiddenException('You are not permitted to change the salary for this job.');
      }

      const updated = await tx.$executeRaw`
        UPDATE rms.job_requirements
           SET job_title                 = ${dto.jobTitle},
               department                = ${dto.department ?? null},
               technology_entry_id       = ${dto.technologyEntryId ?? null}::uuid,
               experience_level_entry_id = ${dto.experienceLevelEntryId ?? null}::uuid,
               employment_type           = ${dto.employmentType},
               work_mode                 = ${dto.workMode},
               min_experience_years      = ${dto.minExperienceYears},
               max_experience_years      = ${dto.maxExperienceYears ?? null},
               description               = ${dto.description},
               responsibilities          = ${dto.responsibilities ?? null},
               qualifications            = ${dto.qualifications ?? null},
               location_city             = ${dto.locationCity ?? null},
               location_state            = ${dto.locationState ?? null},
               location_country_code     = ${dto.locationCountryCode ?? null},
               number_of_positions       = ${dto.numberOfPositions},
               min_salary                = CASE WHEN ${access.canUpdate} THEN ${dto.minSalary ?? null}::numeric ELSE min_salary END,
               max_salary                = CASE WHEN ${access.canUpdate} THEN ${dto.maxSalary ?? null}::numeric ELSE max_salary END,
               salary_currency_code      = CASE WHEN ${access.canUpdate} THEN ${dto.salaryCurrencyCode ?? null}::char(3) ELSE salary_currency_code END,
               salary_period             = ${dto.salaryPeriod ?? 'ANNUAL'},
               opening_date              = ${dto.openingDate ?? null}::date,
               closing_date              = ${dto.closingDate ?? null}::date,
               hiring_manager_user_id    = ${dto.hiringManagerUserId ?? null}::uuid,
               updated_by                = ${actorId}::uuid
         WHERE id = ${jobId}::uuid
           AND is_deleted = FALSE
           AND version = ${dto.version}
      `;

      if (updated === 0) throw new ConcurrencyException('job');

      await this.replaceSkills(tx, jobId, dto.requiredSkills ?? [], actorId);
      await this.replaceAssignments(tx, jobId, dto, actorId);

      if (dto.salaryPermissions) {
        this.assertCanConfigureSalaryAccess();
        await this.writeSalaryPermissions(tx, jobId, dto.salaryPermissions, actorId, false);
      }

      const diff = this.audit.diff(existing as unknown as Record<string, unknown>, {
        job_title: dto.jobTitle,
        department: dto.department ?? null,
        employment_type: dto.employmentType,
        work_mode: dto.workMode,
        number_of_positions: dto.numberOfPositions,
      });

      await this.audit.record(tx, {
        action: 'job.updated',
        entityType: 'job_requirement',
        entityId: jobId,
        entityLabel: dto.jobTitle,
        isSensitiveAccess: salaryChanged,
        changedFields: diff.changedFields,
        before: diff.before,
        after: diff.after,
      });
    });

    return this.getById(jobId);
  }

  async changeStatus(jobId: string, dto: ChangeJobStatusDto): Promise<JobDetail> {
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      await this.policy.assertJobAccess(tx, jobId);

      const existing = await this.loadJobRow(tx, jobId);
      const current = existing.job_status as JobStatus;

      if (current === dto.jobStatus) return;

      if (!TRANSITIONS[current]?.includes(dto.jobStatus)) {
        throw new ConflictException(
          `A job cannot move from ${current} to ${dto.jobStatus}.`
        );
      }

      // Counted in-transaction so two concurrent publishes cannot both pass.
      if (ACTIVE_STATUSES.includes(dto.jobStatus) && !ACTIVE_STATUSES.includes(current)) {
        const active = await tx.$queryRaw<Array<{ count: string }>>`
          SELECT count(*)::text AS count FROM rms.job_requirements
           WHERE is_deleted = FALSE AND job_status IN ('OPEN', 'ON_HOLD')
        `;
        await this.entitlements.assertWithinLimit(
          FEATURES.MAX_ACTIVE_JOBS,
          Number(active[0]?.count ?? 0)
        );

        await this.assertPublishable(tx, jobId, existing);
      }

      const terminal = dto.jobStatus === 'CLOSED' || dto.jobStatus === 'CANCELLED';

      await tx.$executeRaw`
        UPDATE rms.job_requirements
           SET job_status   = ${dto.jobStatus},
               published_at = CASE WHEN ${dto.jobStatus === 'OPEN'} AND published_at IS NULL
                                   THEN now() ELSE published_at END,
               closed_at    = CASE WHEN ${terminal} THEN now() ELSE NULL END,
               updated_by   = ${actorId}::uuid
         WHERE id = ${jobId}::uuid AND is_deleted = FALSE
      `;

      await this.audit.record(tx, {
        action: `job.${dto.jobStatus.toLowerCase()}`,
        entityType: 'job_requirement',
        entityId: jobId,
        entityLabel: existing.job_title,
        before: { jobStatus: current },
        after: { jobStatus: dto.jobStatus, reason: dto.reason ?? null },
      });

      if (dto.jobStatus === 'OPEN') {
        await this.outbox.publish(tx, {
          eventType: DOMAIN_EVENTS.JOB_PUBLISHED,
          aggregateType: 'job_requirement',
          aggregateId: jobId,
          payload: { jobRequirementId: jobId, publishedByUserId: actorId },
        });
      } else if (terminal) {
        await this.outbox.publish(tx, {
          eventType: DOMAIN_EVENTS.JOB_CLOSED,
          aggregateType: 'job_requirement',
          aggregateId: jobId,
          payload: { jobRequirementId: jobId, jobStatus: dto.jobStatus, closedByUserId: actorId },
        });
      }
    });

    return this.getById(jobId);
  }

  async updateSalaryPermissions(
    jobId: string,
    dto: JobSalaryPermissionsDto
  ): Promise<JobDetail> {
    this.assertCanConfigureSalaryAccess();
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      await this.policy.assertJobAccess(tx, jobId);
      const existing = await this.loadSalaryPermissions(tx, jobId);

      await this.writeSalaryPermissions(tx, jobId, dto, actorId, false);

      await this.audit.record(tx, {
        action: 'job.salary_access_configured',
        entityType: 'job_requirement',
        entityId: jobId,
        isSensitiveAccess: true,
        before: existing as unknown as Record<string, unknown>,
        after: dto as unknown as Record<string, unknown>,
      });
    });

    return this.getById(jobId);
  }

  async softDelete(jobId: string): Promise<void> {
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      await this.policy.assertJobAccess(tx, jobId);
      const existing = await this.loadJobRow(tx, jobId);

      const applications = await tx.$queryRaw<Array<{ count: string }>>`
        SELECT count(*)::text AS count
          FROM rms.candidate_job_applications
         WHERE job_requirement_id = ${jobId}::uuid AND is_deleted = FALSE
      `;

      if (Number(applications[0]?.count ?? 0) > 0) {
        throw new ConflictException(
          'This job has candidate applications. Close or cancel it instead of deleting it.'
        );
      }

      await tx.$executeRaw`
        UPDATE rms.job_requirements
           SET is_deleted = TRUE, deleted_by = ${actorId}::uuid, job_status = 'CANCELLED'
         WHERE id = ${jobId}::uuid AND is_deleted = FALSE
      `;

      for (const table of [
        'job_recruiters',
        'job_interview_panels',
        'job_hr_users',
        'job_required_skills',
        'job_salary_permissions',
      ]) {
        // Table names come from this fixed literal list, never from input.
        await tx.$executeRawUnsafe(
          `UPDATE rms.${table} SET is_deleted = TRUE, deleted_by = $1::uuid
            WHERE job_requirement_id = $2::uuid AND is_deleted = FALSE`,
          actorId,
          jobId
        );
      }

      await this.audit.record(tx, {
        action: 'job.soft_deleted',
        entityType: 'job_requirement',
        entityId: jobId,
        entityLabel: existing.job_title,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // helpers
  // ---------------------------------------------------------------------------

  private isTenantWide(): boolean {
    return this.context.principal?.roles.includes('COMPANY_ADMIN') ?? false;
  }

  private assertCanConfigureSalaryAccess(): void {
    const principal = this.context.principal;
    if (!principal?.permissions.has(PERMISSIONS.JOB_CONFIGURE_SALARY_ACCESS)) {
      throw new ForbiddenException('You are not permitted to configure salary access.');
    }
  }

  private async canConfigureSalaryOnCreate(): Promise<boolean> {
    // On create there is no job row yet, so the per-job matrix cannot apply;
    // the plain salary.update permission governs.
    return this.context.principal?.permissions.has(PERMISSIONS.SALARY_UPDATE) ?? false;
  }

  private assertSalaryPayloadPermitted(dto: CreateJobDto): void {
    const supplied =
      dto.minSalary !== undefined || dto.maxSalary !== undefined || dto.salaryCurrencyCode !== undefined;

    if (supplied && !this.context.principal?.permissions.has(PERMISSIONS.SALARY_UPDATE)) {
      throw new ForbiddenException('You are not permitted to set a salary band.');
    }

    if ((dto.minSalary !== undefined || dto.maxSalary !== undefined) && !dto.salaryCurrencyCode) {
      throw new ValidationException([
        {
          field: 'salaryCurrencyCode',
          message: 'A currency is required when a salary band is given.',
        },
      ]);
    }
  }

  private assertDateOrder(dto: CreateJobDto): void {
    if (!dto.openingDate || !dto.closingDate) return;
    if (new Date(dto.closingDate) < new Date(dto.openingDate)) {
      throw new ValidationException([
        { field: 'closingDate', message: 'The closing date cannot be before the opening date.' },
      ]);
    }
  }

  private async assertPublishable(tx: TenantTx, jobId: string, row: JobRow): Promise<void> {
    const recruiters = await tx.$queryRaw<Array<{ count: string }>>`
      SELECT count(*)::text AS count FROM rms.job_recruiters
       WHERE job_requirement_id = ${jobId}::uuid AND is_deleted = FALSE
    `;

    if (Number(recruiters[0]?.count ?? 0) === 0) {
      throw new ConflictException('Assign at least one recruiter before opening this job.');
    }

    if (row.closing_date && row.closing_date < new Date(new Date().toDateString())) {
      throw new ConflictException('The closing date has already passed.');
    }
  }

  private async assertAssignmentsValid(tx: TenantTx, dto: CreateJobDto): Promise<void> {
    await this.policy.assertAssignableUsers(tx, dto.recruiterUserIds ?? [], 'RECRUITER');
    await this.policy.assertAssignableUsers(tx, dto.interviewPanelUserIds ?? [], 'INTERVIEW_PANEL');
    await this.policy.assertAssignableUsers(tx, dto.hrUserIds ?? [], 'HR');

    if (dto.hiringManagerUserId) {
      const rows = await tx.$queryRaw<Array<{ found: boolean }>>`
        SELECT EXISTS (
          SELECT 1 FROM rms.users
           WHERE id = ${dto.hiringManagerUserId}::uuid
             AND is_deleted = FALSE AND is_enabled = TRUE AND user_type = 'EMPLOYEE'
        ) AS found
      `;
      if (!rows[0]?.found) {
        throw new ValidationException([
          { field: 'hiringManagerUserId', message: 'The selected hiring manager is not available.' },
        ]);
      }
    }
  }

  private async replaceSkills(
    tx: TenantTx,
    jobId: string,
    skills: NonNullable<CreateJobDto['requiredSkills']>,
    actorId: string | null
  ): Promise<void> {
    const tenantId = this.context.requireTenantId();

    await tx.$executeRaw`
      UPDATE rms.job_required_skills
         SET is_deleted = TRUE, deleted_by = ${actorId}::uuid
       WHERE job_requirement_id = ${jobId}::uuid AND is_deleted = FALSE
    `;

    for (const skill of skills) {
      await tx.$executeRaw`
        INSERT INTO rms.job_required_skills
               (tenant_id, job_requirement_id, skill_name, is_mandatory, min_years, weight, created_by)
        VALUES (${tenantId}::uuid, ${jobId}::uuid, ${skill.skillName},
                ${skill.isMandatory ?? true}, ${skill.minYears ?? null}, ${skill.weight ?? 1},
                ${actorId}::uuid)
      `;
    }
  }

  private async replaceAssignments(
    tx: TenantTx,
    jobId: string,
    dto: CreateJobDto,
    actorId: string | null
  ): Promise<void> {
    await this.syncAssignment(tx, 'job_recruiters', jobId, dto.recruiterUserIds ?? [], actorId);
    await this.syncAssignment(tx, 'job_hr_users', jobId, dto.hrUserIds ?? [], actorId);
    await this.syncAssignment(
      tx,
      'job_interview_panels',
      jobId,
      dto.interviewPanelUserIds ?? [],
      actorId
    );
  }

  /**
   * Reconciles one assignment table.
   *
   * Existing rows are revived rather than duplicated, because the partial unique
   * index is scoped to is_deleted = FALSE and a plain re-insert would collide
   * with a previously removed assignment.
   */
  private async syncAssignment(
    tx: TenantTx,
    table: 'job_recruiters' | 'job_hr_users' | 'job_interview_panels',
    jobId: string,
    userIds: string[],
    actorId: string | null
  ): Promise<void> {
    const tenantId = this.context.requireTenantId();

    await tx.$executeRawUnsafe(
      `UPDATE rms.${table}
          SET is_deleted = TRUE, deleted_by = $1::uuid
        WHERE job_requirement_id = $2::uuid
          AND is_deleted = FALSE
          AND NOT (user_id = ANY($3::uuid[]))`,
      actorId,
      jobId,
      userIds
    );

    if (userIds.length === 0) return;

    await tx.$executeRawUnsafe(
      `UPDATE rms.${table}
          SET is_deleted = FALSE, deleted_by = NULL, deleted_at = NULL, updated_by = $1::uuid
        WHERE job_requirement_id = $2::uuid
          AND is_deleted = TRUE
          AND user_id = ANY($3::uuid[])`,
      actorId,
      jobId,
      userIds
    );

    await tx.$executeRawUnsafe(
      `INSERT INTO rms.${table} (tenant_id, job_requirement_id, user_id, assigned_by, created_by)
       SELECT $1::uuid, $2::uuid, u.id, $3::uuid, $3::uuid
         FROM rms.users u
        WHERE u.id = ANY($4::uuid[])
          AND NOT EXISTS (
                SELECT 1 FROM rms.${table} x
                 WHERE x.job_requirement_id = $2::uuid
                   AND x.user_id = u.id
                   AND x.is_deleted = FALSE)`,
      tenantId,
      jobId,
      actorId,
      userIds
    );
  }

  private async writeSalaryPermissions(
    tx: TenantTx,
    jobId: string,
    dto: JobSalaryPermissionsDto | undefined,
    actorId: string | null,
    isCreate: boolean
  ): Promise<void> {
    const tenantId = this.context.requireTenantId();

    // Defaults come from company settings so a company-wide policy does not have
    // to be restated on every job.
    const defaults = await tx.$queryRaw<
      Array<{
        recruiter_can_view_salary_default: boolean;
        panel_can_view_salary_default: boolean;
        hr_can_view_salary_default: boolean;
      }>
    >`
      SELECT recruiter_can_view_salary_default, panel_can_view_salary_default, hr_can_view_salary_default
        FROM rms.company_settings
       WHERE is_deleted = FALSE
       LIMIT 1
    `;

    const base = defaults[0];
    const resolved = {
      panelView: dto?.panelCanViewSalary ?? base?.panel_can_view_salary_default ?? false,
      panelUpdate: dto?.panelCanUpdateSalary ?? false,
      hrView: dto?.hrCanViewSalary ?? base?.hr_can_view_salary_default ?? true,
      hrUpdate: dto?.hrCanUpdateSalary ?? false,
      recruiterView: dto?.recruiterCanViewSalary ?? base?.recruiter_can_view_salary_default ?? false,
      recruiterUpdate: dto?.recruiterCanUpdateSalary ?? false,
    };

    // Update implies view. The database enforces this too; normalising here
    // turns a would-be 500 into the behaviour the admin plainly intended.
    resolved.panelView ||= resolved.panelUpdate;
    resolved.hrView ||= resolved.hrUpdate;
    resolved.recruiterView ||= resolved.recruiterUpdate;

    if (!isCreate) {
      const updated = await tx.$executeRaw`
        UPDATE rms.job_salary_permissions
           SET panel_can_view_salary       = ${resolved.panelView},
               panel_can_update_salary     = ${resolved.panelUpdate},
               hr_can_view_salary          = ${resolved.hrView},
               hr_can_update_salary        = ${resolved.hrUpdate},
               recruiter_can_view_salary   = ${resolved.recruiterView},
               recruiter_can_update_salary = ${resolved.recruiterUpdate},
               updated_by                  = ${actorId}::uuid
         WHERE job_requirement_id = ${jobId}::uuid AND is_deleted = FALSE
      `;
      if (updated > 0) return;
    }

    await tx.$executeRaw`
      INSERT INTO rms.job_salary_permissions
             (tenant_id, job_requirement_id, panel_can_view_salary, panel_can_update_salary,
              hr_can_view_salary, hr_can_update_salary, recruiter_can_view_salary,
              recruiter_can_update_salary, created_by)
      VALUES (${tenantId}::uuid, ${jobId}::uuid, ${resolved.panelView}, ${resolved.panelUpdate},
              ${resolved.hrView}, ${resolved.hrUpdate}, ${resolved.recruiterView},
              ${resolved.recruiterUpdate}, ${actorId}::uuid)
    `;
  }

  private async loadJobRow(tx: TenantTx, jobId: string): Promise<JobRow> {
    const rows = await tx.$queryRaw<JobRow[]>`
      SELECT j.id,
             j.job_reference_number,
             j.job_title,
             j.department,
             j.technology_entry_id,
             le.display_name AS technology_name,
             j.experience_level_entry_id,
             j.employment_type,
             j.work_mode,
             j.job_status,
             j.min_experience_years,
             j.max_experience_years,
             j.description,
             j.responsibilities,
             j.qualifications,
             j.location_city,
             j.location_state,
             j.location_country_code,
             j.number_of_positions,
             j.positions_filled,
             j.min_salary,
             j.max_salary,
             j.salary_currency_code,
             j.salary_period,
             j.opening_date,
             j.closing_date,
             j.published_at,
             j.closed_at,
             j.hiring_manager_user_id,
             j.default_question_set_version_id,
             j.created_at,
             j.created_by,
             j.updated_at,
             j.updated_by,
             j.version,
             (SELECT count(*)::text FROM rms.candidate_job_applications a
               WHERE a.job_requirement_id = j.id AND a.is_deleted = FALSE) AS application_count
        FROM rms.job_requirements j
        LEFT JOIN rms.lookup_entries le ON le.id = j.technology_entry_id
       WHERE j.id = ${jobId}::uuid AND j.is_deleted = FALSE
    `;

    const row = rows[0];
    if (!row) throw new NotFoundException('Job', { jobId });
    return row;
  }

  private async loadSalaryPermissions(
    tx: TenantTx,
    jobId: string
  ): Promise<SalaryPermissionRow> {
    const rows = await tx.$queryRaw<SalaryPermissionRow[]>`
      SELECT panel_can_view_salary, panel_can_update_salary, hr_can_view_salary,
             hr_can_update_salary, recruiter_can_view_salary, recruiter_can_update_salary
        FROM rms.job_salary_permissions
       WHERE job_requirement_id = ${jobId}::uuid AND is_deleted = FALSE
       LIMIT 1
    `;
    return rows[0] ?? DEFAULT_SALARY_PERMISSIONS;
  }

  private async loadDetail(tx: TenantTx, jobId: string): Promise<JobDetail> {
    const row = await this.loadJobRow(tx, jobId);
    const access = await this.salary.forJob(tx, jobId);
    const permissions = await this.loadSalaryPermissions(tx, jobId);

    const skills = await tx.$queryRaw<SkillRow[]>`
      SELECT id, skill_name, is_mandatory, min_years, weight
        FROM rms.job_required_skills
       WHERE job_requirement_id = ${jobId}::uuid AND is_deleted = FALSE
       ORDER BY is_mandatory DESC, weight DESC, skill_name
    `;

    const recruiters = await this.loadAssignments(tx, 'job_recruiters', jobId);
    const panels = await this.loadAssignments(tx, 'job_interview_panels', jobId);
    const hrUsers = await this.loadAssignments(tx, 'job_hr_users', jobId);

    const hiringManager = row.hiring_manager_user_id
      ? await this.loadHiringManager(tx, row.hiring_manager_user_id)
      : null;

    return {
      ...this.toSummary(row, access),
      description: row.description,
      responsibilities: row.responsibilities,
      qualifications: row.qualifications,
      requiredSkills: skills.map((skill) => ({
        id: skill.id,
        skillName: skill.skill_name,
        isMandatory: skill.is_mandatory,
        minYears: toNumber(skill.min_years),
        weight: skill.weight,
      })),
      locationState: row.location_state,
      locationCountryCode: row.location_country_code,
      recruiters,
      interviewPanels: panels,
      hrUsers,
      hiringManager,
      salaryPermissions: {
        panelCanViewSalary: permissions.panel_can_view_salary,
        panelCanUpdateSalary: permissions.panel_can_update_salary,
        hrCanViewSalary: permissions.hr_can_view_salary,
        hrCanUpdateSalary: permissions.hr_can_update_salary,
        recruiterCanViewSalary: permissions.recruiter_can_view_salary,
        recruiterCanUpdateSalary: permissions.recruiter_can_update_salary,
      },
      defaultQuestionSetVersionId: row.default_question_set_version_id,
      publishedAt: row.published_at?.toISOString() ?? null,
      closedAt: row.closed_at?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
      createdBy: row.created_by,
      updatedAt: row.updated_at?.toISOString() ?? null,
      updatedBy: row.updated_by,
      version: row.version,
    };
  }

  private async loadAssignments(
    tx: TenantTx,
    table: 'job_recruiters' | 'job_hr_users' | 'job_interview_panels',
    jobId: string
  ) {
    const rows = await tx.$queryRawUnsafe<AssignmentRow[]>(
      `SELECT a.user_id, u.display_name, u.first_name, u.last_name, u.email,
              ${table === 'job_interview_panels' ? 'a.is_lead AS is_primary' : 'a.is_primary'},
              ${table === 'job_interview_panels' ? 'a.panel_round' : 'NULL::int AS panel_round'}
         FROM rms.${table} a
         JOIN rms.users u ON u.id = a.user_id AND u.is_deleted = FALSE
        WHERE a.job_requirement_id = $1::uuid AND a.is_deleted = FALSE
        ORDER BY ${table === 'job_interview_panels' ? 'a.is_lead' : 'a.is_primary'} DESC, u.first_name`,
      jobId
    );

    return rows.map((row) => ({
      userId: row.user_id,
      displayName: row.display_name ?? `${row.first_name} ${row.last_name}`,
      email: row.email,
      isPrimary: row.is_primary,
      ...(row.panel_round !== null ? { panelRound: row.panel_round } : {}),
    }));
  }

  private async loadHiringManager(tx: TenantTx, userId: string) {
    const rows = await tx.$queryRaw<
      Array<{ display_name: string | null; first_name: string; last_name: string; email: string }>
    >`
      SELECT display_name, first_name, last_name, email
        FROM rms.users WHERE id = ${userId}::uuid AND is_deleted = FALSE
    `;
    const row = rows[0];
    if (!row) return null;

    return {
      userId,
      displayName: row.display_name ?? `${row.first_name} ${row.last_name}`,
      email: row.email,
      isPrimary: true,
    };
  }

  /**
   * The salary key is added only when access is granted. Omitting it - rather
   * than sending nulls - is what keeps "no permission" indistinguishable from
   * "no band recorded".
   */
  private toSummary(row: JobRow, access: SalaryAccess): JobSummary {
    const summary: JobSummary = {
      id: row.id,
      jobReferenceNumber: row.job_reference_number,
      jobTitle: row.job_title,
      department: row.department,
      technology: row.technology_name,
      employmentType: row.employment_type as JobSummary['employmentType'],
      workMode: row.work_mode as JobSummary['workMode'],
      jobStatus: row.job_status as JobStatus,
      minExperienceYears: toNumber(row.min_experience_years) ?? 0,
      maxExperienceYears: toNumber(row.max_experience_years),
      locationCity: row.location_city,
      numberOfPositions: row.number_of_positions,
      positionsFilled: row.positions_filled,
      applicationCount: Number(row.application_count ?? 0),
      openingDate: row.opening_date ? row.opening_date.toISOString().slice(0, 10) : null,
      closingDate: row.closing_date ? row.closing_date.toISOString().slice(0, 10) : null,
      recruiters: row.recruiters ?? [],
      salaryAccess: access,
    };

    if (access.canView) {
      summary.salary = {
        minSalary: toNumber(row.min_salary),
        maxSalary: toNumber(row.max_salary),
        currencyCode: row.salary_currency_code,
        period: row.salary_period as SalaryPeriod,
      };
    }

    return summary;
  }
}

/** Prisma returns NUMERIC as Decimal; normalise to a JSON-safe number. */
function toNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  return Number(value);
}

function numbersEqual(a: number | undefined, b: unknown): boolean {
  const left = a ?? null;
  const right = toNumber(b);
  return left === right;
}
