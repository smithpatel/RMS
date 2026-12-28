import { randomUUID } from "node:crypto";

import { Injectable } from "@nestjs/common";
import {
  CLOSED_APPLICATION_STATUSES,
  FEATURES,
  PERMISSIONS,
  type ApplicationStage,
  type ApplicationStatus,
  type CandidateApplicationSummary,
  type CandidateDetail,
  type CandidateStatus,
  type CandidateStatusHistoryEntry,
  type CandidateSummary,
} from "@rms/shared";

import {
  TenantTransactionService,
  type TenantTx,
} from "../../common/database/tenant-transaction.service";
import {
  ConcurrencyException,
  ConflictException,
  DuplicateCandidateException,
  ForbiddenException,
  NotFoundException,
  ValidationException,
} from "../../common/errors";
import { DOMAIN_EVENTS } from "../../common/events/domain-events";
import { OutboxService } from "../../common/events/outbox.service";
import { RequestContextService } from "../../common/tenant/request-context.service";
import {
  paginate,
  resolveSort,
  type PageQueryDto,
} from "../../common/validation";
import { AuditService } from "../audit/audit.service";
import { ResourcePolicyService } from "../authorization/resource-policy.service";
import {
  SalaryAccessService,
  type SalaryAccess,
} from "../authorization/salary-access.service";
import { EntitlementService } from "../entitlements/entitlement.service";
import type {
  ApplyToJobDto,
  AttachDocumentDto,
  CandidateListQueryDto,
  ChangeCandidateStatusDto,
  CreateCandidateDto,
  DuplicateCheckQueryDto,
  UpdateApplicationDto,
  UpdateCandidateDto,
} from "./dto/candidate.dto";

const SORTABLE: Readonly<Record<string, string>> = {
  fullName: "c.full_name",
  candidateReferenceNumber: "c.candidate_reference_number",
  email: "c.email",
  candidateStatus: "c.candidate_status",
  totalExperienceYears: "c.total_experience_years",
  createdAt: "c.created_at",
  updatedAt: "c.updated_at",
};

/**
 * Statuses from which a candidate record is considered finished. Re-applying is
 * still allowed - that is what attempt_number is for - but the status change
 * itself is one-directional out of these.
 */
const TERMINAL_CANDIDATE_STATUSES: readonly CandidateStatus[] = [
  "HIRED",
  "BLACKLISTED",
];

interface CandidateRow {
  id: string;
  candidate_reference_number: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  full_name: string | null;
  email: string;
  alternate_email: string | null;
  date_of_birth: Date | null;
  blood_group: string | null;
  address: string | null;
  mobile_number: string;
  mobile_country_code: string | null;
  employee_id: string | null;
  laptop_serial_number: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relationship: string | null;
  emergency_contact_number: string | null;
  bank_account_holder_name: string | null;
  bank_name: string | null;
  bank_branch_name: string | null;
  bank_account_number: string | null;
  bank_ifsc_code: string | null;
  employee_signature: string | null;
  employee_declaration_date: Date | null;
  employee_information_confirmed: boolean;
  current_company: string | null;
  current_position: string | null;
  current_ctc: unknown;
  expected_ctc: unknown;
  ctc_currency_code: string | null;
  total_experience_years: unknown;
  relevant_experience_years: unknown;
  notice_period_days: number | null;
  last_working_date: Date | null;
  ready_to_relocate: boolean;
  preferred_locations: string[];
  highest_qualification: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  source: string | null;
  source_details: string | null;
  candidate_status: string;
  recruiter_notes: string | null;
  owner_user_id: string | null;
  resume_file_asset_id: string | null;
  consent_given: boolean;
  consent_given_at: Date | null;
  application_count: string;
  has_open_applications: boolean;
  primary_skills: string[];
  latest_evaluation_overall_rating: unknown;
  latest_evaluation_recommendation: string | null;
  created_at: Date;
  created_by: string | null;
  updated_at: Date | null;
  updated_by: string | null;
  version: number;
}

/**
 * Candidate records and their job applications.
 *
 * Duplicate prevention leans on the generated, normalised columns rather than
 * on anything computed here: email_normalized and mobile_normalized are STORED
 * columns with tenant-scoped partial unique indexes, so two recruiters racing
 * to add the same person cannot both win. The pre-check below exists only to
 * turn that race into a helpful message with the existing record's id.
 *
 * Compensation is treated exactly like job salary: the keys are omitted from
 * the response unless the caller passes the per-job salary check, and are
 * ignored on write unless the caller holds salary.update.
 */
@Injectable()
export class CandidatesService {
  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly policy: ResourcePolicyService,
    private readonly salary: SalaryAccessService,
    private readonly entitlements: EntitlementService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly context: RequestContextService,
  ) {}

  async list(query: CandidateListQueryDto) {
    const { column } = resolveSort(query.sortBy, SORTABLE, "c.created_at");
    const direction = query.sortDir === "asc" ? "ASC" : "DESC";
    const search = query.search ? `%${query.search}%` : null;
    const tenantId = this.context.requireTenantId();
    const viewerId = this.isTenantWide()
      ? null
      : (this.context.principal?.userId ?? null);

    return this.transactions.run(async (tx) => {
      const filter = `
         WHERE c.tenant_id = $1::uuid
           AND c.is_deleted = FALSE
           AND ($2::text IS NULL OR c.candidate_status = $2::text)
           AND ($3::uuid IS NULL OR EXISTS (
                 SELECT 1 FROM rms.candidate_job_applications a
                  WHERE a.tenant_id = c.tenant_id
                    AND a.candidate_id = c.id
                    AND a.is_deleted = FALSE
                    AND a.job_requirement_id = $3::uuid))
           AND ($4::uuid IS NULL OR c.owner_user_id = $4::uuid)
           AND ($5::numeric IS NULL OR c.total_experience_years >= $5::numeric)
           AND ($6::text IS NULL OR c.full_name ILIKE $6 OR c.email ILIKE $6
                OR c.candidate_reference_number ILIKE $6 OR c.current_company ILIKE $6)
           AND ($7::text[] IS NULL OR NOT EXISTS (
                 SELECT 1 FROM unnest($7::text[]) AS wanted(skill)
                  WHERE NOT EXISTS (
                        SELECT 1 FROM rms.candidate_skills s
                         WHERE s.tenant_id = c.tenant_id
                           AND s.candidate_id = c.id
                           AND s.is_deleted = FALSE
                           AND s.skill_normalized = lower(btrim(wanted.skill)))))
           AND ($8::uuid IS NULL OR c.owner_user_id = $8::uuid OR EXISTS (
                 SELECT 1 FROM rms.candidate_job_applications a
                  WHERE a.tenant_id = c.tenant_id
                    AND a.candidate_id = c.id
                    AND a.is_deleted = FALSE
                    AND (a.assigned_recruiter_user_id = $8::uuid
                      OR a.assigned_hr_user_id = $8::uuid
                      OR EXISTS (SELECT 1 FROM rms.job_recruiters       r WHERE r.tenant_id = c.tenant_id AND r.job_requirement_id = a.job_requirement_id AND r.user_id = $8::uuid AND r.is_deleted = FALSE)
                      OR EXISTS (SELECT 1 FROM rms.job_interview_panels p WHERE p.tenant_id = c.tenant_id AND p.job_requirement_id = a.job_requirement_id AND p.user_id = $8::uuid AND p.is_deleted = FALSE)
                      OR EXISTS (SELECT 1 FROM rms.job_hr_users         h WHERE h.tenant_id = c.tenant_id AND h.job_requirement_id = a.job_requirement_id AND h.user_id = $8::uuid AND h.is_deleted = FALSE))))
      `;

      const params = [
        tenantId,
        query.candidateStatus ?? null,
        query.jobRequirementId ?? null,
        query.ownerUserId ?? null,
        query.minExperienceYears ?? null,
        search,
        query.skills && query.skills.length > 0 ? query.skills : null,
        viewerId,
      ];

      const rows = await tx.$queryRawUnsafe<CandidateRow[]>(
        `
         SELECT c.id,
           c.candidate_reference_number,
           c.first_name,
           c.middle_name,
           c.last_name,
           c.full_name,
           c.email,
           c.alternate_email,
           c.date_of_birth,
           c.blood_group,
           (SELECT a.address_line1
              FROM rms.candidate_addresses a
             WHERE a.tenant_id = c.tenant_id
               AND a.candidate_id = c.id
               AND a.address_type = 'CURRENT'
               AND a.is_deleted = FALSE
             ORDER BY a.created_at DESC
             LIMIT 1) AS address,
           c.mobile_number,
           c.mobile_country_code,
           c.employee_id,
           c.laptop_serial_number,
           c.emergency_contact_name,
           c.emergency_contact_relationship,
           c.emergency_contact_number,
           c.bank_account_holder_name,
           c.bank_name,
           c.bank_branch_name,
           c.bank_account_number,
           c.bank_ifsc_code,
           c.employee_signature,
           c.employee_declaration_date,
           c.employee_information_confirmed,
           c.current_company,
           c.current_position,
           c.current_ctc,
           c.expected_ctc,
           c.ctc_currency_code,
           c.total_experience_years,
           c.relevant_experience_years,
           c.notice_period_days,
           c.last_working_date,
           c.ready_to_relocate,
           c.preferred_locations,
           c.highest_qualification,
           c.linkedin_url,
           c.portfolio_url,
           c.source,
           c.source_details,
           c.candidate_status,
           c.recruiter_notes,
           c.owner_user_id,
           c.resume_file_asset_id,
           c.consent_given,
           c.consent_given_at,
           c.created_at,
           c.created_by,
           c.updated_at,
           c.updated_by,
           c.version,
               (SELECT count(*)::text FROM rms.candidate_job_applications a
                 WHERE a.tenant_id = c.tenant_id
                   AND a.candidate_id = c.id
                   AND a.is_deleted = FALSE) AS application_count,
               EXISTS (SELECT 1 FROM rms.candidate_job_applications a
                        WHERE a.tenant_id = c.tenant_id
                          AND a.candidate_id = c.id
                          AND a.is_deleted = FALSE
                          AND a.application_status <> ALL($9::text[])) AS has_open_applications,
               ARRAY(SELECT s.skill_name FROM rms.candidate_skills s
                      WHERE s.tenant_id = c.tenant_id
                        AND s.candidate_id = c.id
                        AND s.is_deleted = FALSE
                        AND s.is_primary = TRUE
                      ORDER BY s.skill_name) AS primary_skills,
               (SELECT e.overall_rating FROM rms.candidate_evaluations e
                 WHERE e.interview_id = (SELECT i.id FROM rms.interviews i
                   WHERE i.tenant_id = c.tenant_id
                     AND i.candidate_id = c.id
                     AND i.is_deleted = FALSE
                   ORDER BY i.created_at DESC LIMIT 1)
                   AND e.tenant_id = c.tenant_id
                   AND e.evaluation_status <> 'WITHDRAWN'
                 ORDER BY e.updated_at DESC NULLS LAST, e.created_at DESC LIMIT 1) AS latest_evaluation_overall_rating,
               (SELECT e.recommendation FROM rms.candidate_evaluations e
                 WHERE e.interview_id = (SELECT i.id FROM rms.interviews i
                   WHERE i.tenant_id = c.tenant_id
                     AND i.candidate_id = c.id
                     AND i.is_deleted = FALSE
                   ORDER BY i.created_at DESC LIMIT 1)
                   AND e.tenant_id = c.tenant_id
                   AND e.evaluation_status <> 'WITHDRAWN'
                 ORDER BY e.updated_at DESC NULLS LAST, e.created_at DESC LIMIT 1) AS latest_evaluation_recommendation
          FROM rms.candidates c
          ${filter}
         ORDER BY ${column} ${direction}
         LIMIT $10 OFFSET $11
        `,
        ...params,
        [...CLOSED_APPLICATION_STATUSES],
        query.take,
        query.skip,
      );

      const totals = await tx.$queryRawUnsafe<Array<{ total: string }>>(
        `SELECT count(*)::text AS total FROM rms.candidates c ${filter}`,
        ...params,
      );

      // Compensation visibility is derived from the jobs each candidate has
      // applied to, so it is resolved per row rather than assumed for the page.
      const summaries: CandidateSummary[] = [];
      for (const row of rows) {
        summaries.push(
          this.toSummary(row, await this.salary.forCandidate(tx, row.id)),
        );
      }

      return paginate(
        summaries,
        Number(totals[0]?.total ?? 0),
        query as PageQueryDto,
      );
    });
  }

  async getById(candidateId: string): Promise<CandidateDetail> {
    return this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);
      return this.loadDetail(tx, candidateId);
    });
  }

  /**
   * Pre-flight duplicate check for the "add candidate" form.
   *
   * Returns only whether a match exists and its reference number - never the
   * full record, because the caller may not be entitled to see a candidate
   * owned by a different recruiter.
   */
  async checkDuplicate(query: DuplicateCheckQueryDto) {
    if (!query.email && !query.mobileNumber) {
      throw new ValidationException([
        {
          field: "email",
          message: "Provide an email address or a mobile number.",
        },
      ]);
    }

    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          candidate_reference_number: string;
          matched_on: string;
        }>
      >`
        SELECT id, candidate_reference_number,
               CASE WHEN email_normalized = lower(btrim(${query.email ?? ""}))
                    THEN 'email' ELSE 'mobile' END AS matched_on
          FROM rms.candidates
         WHERE tenant_id = ${this.context.requireTenantId()}::uuid
           AND is_deleted = FALSE
           AND ( (${query.email ?? null}::text IS NOT NULL
                  AND email_normalized = lower(btrim(${query.email ?? ""})))
              OR (${query.mobileNumber ?? null}::text IS NOT NULL
                  AND mobile_normalized = regexp_replace(${query.mobileNumber ?? ""}, '[^0-9]', '', 'g')) )
         LIMIT 1
      `;

      const match = rows[0];
      return {
        isDuplicate: Boolean(match),
        matchedOn: match?.matched_on ?? null,
        candidateReferenceNumber: match?.candidate_reference_number ?? null,
      };
    });
  }

  async create(dto: CreateCandidateDto): Promise<CandidateDetail> {
    this.assertExperienceCoherent(dto);
    const canSetCompensation = this.holdsSalaryUpdate();
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    const candidateId = await this.transactions.run(async (tx) => {
      const total = await tx.$queryRaw<Array<{ count: string }>>`
        SELECT count(*)::text AS count
          FROM rms.candidates
         WHERE tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
      `;
      await this.entitlements.assertWithinLimit(
        FEATURES.MAX_CANDIDATES,
        Number(total[0]?.count ?? 0),
      );

      await this.assertNotDuplicate(tx, dto.email, dto.mobileNumber, null);

      const newId = randomUUID();

      await tx.$executeRaw`
        INSERT INTO rms.candidates
               (id, tenant_id, candidate_reference_number, first_name, middle_name, last_name,
                email, alternate_email, mobile_number, mobile_country_code,
                date_of_birth, blood_group, employee_id, laptop_serial_number,
                emergency_contact_name, emergency_contact_relationship, emergency_contact_number,
                bank_account_holder_name, bank_name, bank_branch_name, bank_account_number,
                bank_ifsc_code, employee_signature, employee_declaration_date,
                employee_information_confirmed,
                current_company, current_position, current_ctc, expected_ctc, ctc_currency_code,
                total_experience_years, relevant_experience_years, notice_period_entry_id,
                notice_period_days, last_working_date, ready_to_relocate, preferred_locations,
                highest_qualification, linkedin_url, portfolio_url, source, source_details,
                referred_by_user_id, candidate_status, recruiter_notes, owner_user_id,
                consent_given, consent_given_at, consent_source, created_by)
        VALUES (${newId}::uuid, ${tenantId}::uuid,
                app.next_reference_number('CAN', ${tenantId}::uuid),
                ${dto.firstName}, ${dto.middleName ?? null}, ${dto.lastName},
                ${dto.email}, ${dto.alternateEmail ?? null}, ${dto.mobileNumber},
                ${dto.mobileCountryCode ?? null},
                ${dto.dateOfBirth ?? null}::date, ${dto.bloodGroup ?? null},
                ${dto.employeeId ?? null}, ${dto.laptopSerialNumber ?? null},
                ${dto.emergencyContactName ?? null},
                ${dto.emergencyContactRelationship ?? null},
                ${dto.emergencyContactNumber ?? null},
                ${dto.bankAccountHolderName ?? null}, ${dto.bankName ?? null},
                ${dto.bankBranchName ?? null}, ${dto.bankAccountNumber ?? null},
                ${dto.bankIfscCode ?? null}, ${dto.employeeSignature ?? null},
                ${dto.employeeDeclarationDate ?? null}::date,
                ${dto.employeeInformationConfirmed ?? false},
                ${dto.currentCompany ?? null}, ${dto.currentPosition ?? null},
                ${canSetCompensation ? (dto.currentCtc ?? null) : null},
                ${canSetCompensation ? (dto.expectedCtc ?? null) : null},
                ${canSetCompensation ? (dto.ctcCurrencyCode ?? null) : null},
                ${dto.totalExperienceYears}, ${dto.relevantExperienceYears},
                ${dto.noticePeriodEntryId ?? null}::uuid, ${dto.noticePeriodDays ?? null},
                ${dto.lastWorkingDate ?? null}::date, ${dto.readyToRelocate ?? false},
                ${dto.preferredLocations ?? []}::text[],
                ${dto.highestQualification ?? null}, ${dto.linkedinUrl ?? null},
                ${dto.portfolioUrl ?? null}, ${dto.source ?? null}, ${dto.sourceDetails ?? null},
                ${dto.referredByUserId ?? null}::uuid, 'NEW', ${dto.recruiterNotes ?? null},
                ${dto.ownerUserId ?? actorId}::uuid,
                ${dto.consentGiven}, ${dto.consentGiven ? new Date() : null},
                ${dto.consentGiven ? "RECRUITER_RECORDED" : null},
                ${actorId}::uuid)
      `;

      await this.replaceCurrentAddress(tx, newId, dto.address ?? null, actorId);
      await this.replaceSkills(tx, newId, dto.skills ?? [], actorId);

      await tx.$executeRaw`
        INSERT INTO rms.candidate_status_history
               (tenant_id, candidate_id, new_status, reason, changed_by)
        VALUES (${tenantId}::uuid, ${newId}::uuid, 'NEW', 'Candidate created', ${actorId}::uuid)
      `;

      await this.audit.record(tx, {
        action: "candidate.created",
        entityType: "candidate",
        entityId: newId,
        entityLabel: `${dto.firstName} ${dto.lastName}`,
        after: {
          email: dto.email,
          source: dto.source ?? null,
          consentGiven: dto.consentGiven,
        },
      });

      await this.outbox.publish(tx, {
        eventType: DOMAIN_EVENTS.CANDIDATE_CREATED,
        aggregateType: "candidate",
        aggregateId: newId,
        payload: { candidateId: newId, createdByUserId: actorId },
      });

      return newId;
    });

    return this.getById(candidateId);
  }

  async update(
    candidateId: string,
    dto: UpdateCandidateDto,
  ): Promise<CandidateDetail> {
    this.assertExperienceCoherent(dto);
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    await this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);
      const existing = await this.loadCandidateRow(tx, candidateId);
      const access = await this.salary.forCandidate(tx, candidateId);

      await this.assertNotDuplicate(
        tx,
        dto.email,
        dto.mobileNumber,
        candidateId,
      );

      const compensationChanged =
        !numbersEqual(dto.currentCtc, existing.current_ctc) ||
        !numbersEqual(dto.expectedCtc, existing.expected_ctc) ||
        (dto.ctcCurrencyCode ?? null) !== (existing.ctc_currency_code ?? null);

      if (compensationChanged && !access.canUpdate) {
        throw new ForbiddenException(
          "You are not permitted to change compensation for this candidate.",
        );
      }

      const updated = await tx.$executeRaw`
        UPDATE rms.candidates
           SET first_name                = ${dto.firstName},
               middle_name               = ${dto.middleName ?? null},
               last_name                 = ${dto.lastName},
               email                     = ${dto.email},
               alternate_email           = ${dto.alternateEmail ?? null},
               date_of_birth             = ${dto.dateOfBirth ?? null}::date,
               blood_group               = ${dto.bloodGroup ?? null},
               mobile_number             = ${dto.mobileNumber},
               mobile_country_code       = ${dto.mobileCountryCode ?? null},
               employee_id               = ${dto.employeeId ?? null},
               laptop_serial_number      = ${dto.laptopSerialNumber ?? null},
               emergency_contact_name    = ${dto.emergencyContactName ?? null},
               emergency_contact_relationship = ${dto.emergencyContactRelationship ?? null},
               emergency_contact_number  = ${dto.emergencyContactNumber ?? null},
               bank_account_holder_name  = ${dto.bankAccountHolderName ?? null},
               bank_name                 = ${dto.bankName ?? null},
               bank_branch_name          = ${dto.bankBranchName ?? null},
               bank_account_number       = ${dto.bankAccountNumber ?? null},
               bank_ifsc_code            = ${dto.bankIfscCode ?? null},
               employee_signature        = ${dto.employeeSignature ?? null},
               employee_declaration_date = ${dto.employeeDeclarationDate ?? null}::date,
               employee_information_confirmed = ${dto.employeeInformationConfirmed ?? false},
               current_company           = ${dto.currentCompany ?? null},
               current_position          = ${dto.currentPosition ?? null},
               current_ctc               = CASE WHEN ${access.canUpdate} THEN ${dto.currentCtc ?? null}::numeric ELSE current_ctc END,
               expected_ctc              = CASE WHEN ${access.canUpdate} THEN ${dto.expectedCtc ?? null}::numeric ELSE expected_ctc END,
               ctc_currency_code         = CASE WHEN ${access.canUpdate} THEN ${dto.ctcCurrencyCode ?? null}::char(3) ELSE ctc_currency_code END,
               total_experience_years    = ${dto.totalExperienceYears},
               relevant_experience_years = ${dto.relevantExperienceYears},
               notice_period_entry_id    = ${dto.noticePeriodEntryId ?? null}::uuid,
               notice_period_days        = ${dto.noticePeriodDays ?? null},
               last_working_date         = ${dto.lastWorkingDate ?? null}::date,
               ready_to_relocate         = ${dto.readyToRelocate ?? false},
               preferred_locations       = ${dto.preferredLocations ?? []}::text[],
               highest_qualification     = ${dto.highestQualification ?? null},
               linkedin_url              = ${dto.linkedinUrl ?? null},
               portfolio_url             = ${dto.portfolioUrl ?? null},
               source                    = ${dto.source ?? null},
               source_details            = ${dto.sourceDetails ?? null},
               referred_by_user_id       = ${dto.referredByUserId ?? null}::uuid,
               recruiter_notes           = ${dto.recruiterNotes ?? null},
               owner_user_id             = ${dto.ownerUserId ?? existing.owner_user_id}::uuid,
               consent_given             = ${dto.consentGiven},
               consent_given_at          = CASE WHEN ${dto.consentGiven} AND consent_given_at IS NULL
                                                THEN now() WHEN ${dto.consentGiven} THEN consent_given_at
                                                ELSE NULL END,
               updated_by                = ${actorId}::uuid
         WHERE id = ${candidateId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
           AND version = ${dto.version}
      `;

      if (updated === 0) throw new ConcurrencyException("candidate");

      await this.replaceCurrentAddress(
        tx,
        candidateId,
        dto.address ?? null,
        actorId,
      );
      await this.replaceSkills(tx, candidateId, dto.skills ?? [], actorId);

      const diff = this.audit.diff(
        existing as unknown as Record<string, unknown>,
        {
          first_name: dto.firstName,
          last_name: dto.lastName,
          email: dto.email,
          mobile_number: dto.mobileNumber,
          owner_user_id: dto.ownerUserId ?? existing.owner_user_id,
          consent_given: dto.consentGiven,
        },
      );

      await this.audit.record(tx, {
        action: "candidate.updated",
        entityType: "candidate",
        entityId: candidateId,
        entityLabel: `${dto.firstName} ${dto.lastName}`,
        isSensitiveAccess: compensationChanged,
        changedFields: diff.changedFields,
        before: diff.before,
        after: diff.after,
      });
    });

    return this.getById(candidateId);
  }

  async changeStatus(
    candidateId: string,
    dto: ChangeCandidateStatusDto,
  ): Promise<CandidateDetail> {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    await this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);
      const existing = await this.loadCandidateRow(tx, candidateId);
      const current = existing.candidate_status as CandidateStatus;

      if (current === dto.candidateStatus) return;

      if (TERMINAL_CANDIDATE_STATUSES.includes(current)) {
        throw new ConflictException(
          `A ${current.toLowerCase()} candidate cannot change status.`,
        );
      }

      if (dto.candidateStatus === "BLACKLISTED" && !dto.reason) {
        throw new ValidationException([
          {
            field: "reason",
            message: "A reason is required when blacklisting a candidate.",
          },
        ]);
      }

      await tx.$executeRaw`
        UPDATE rms.candidates
           SET candidate_status = ${dto.candidateStatus}, updated_by = ${actorId}::uuid
         WHERE id = ${candidateId}::uuid AND is_deleted = FALSE
           AND tenant_id = ${tenantId}::uuid
      `;

      await tx.$executeRaw`
        INSERT INTO rms.candidate_status_history
               (tenant_id, candidate_id, previous_status, new_status, reason, comments, changed_by)
        VALUES (${this.context.requireTenantId()}::uuid, ${candidateId}::uuid,
                ${current}, ${dto.candidateStatus}, ${dto.reason ?? null},
                ${dto.comments ?? null}, ${actorId}::uuid)
      `;

      await this.audit.record(tx, {
        action: "candidate.status_changed",
        entityType: "candidate",
        entityId: candidateId,
        entityLabel:
          existing.full_name ?? `${existing.first_name} ${existing.last_name}`,
        isSensitiveAccess: dto.candidateStatus === "BLACKLISTED",
        before: { candidateStatus: current },
        after: {
          candidateStatus: dto.candidateStatus,
          reason: dto.reason ?? null,
        },
      });

      await this.outbox.publish(tx, {
        eventType: DOMAIN_EVENTS.CANDIDATE_STATUS_CHANGED,
        aggregateType: "candidate",
        aggregateId: candidateId,
        payload: {
          candidateId,
          previousStatus: current,
          newStatus: dto.candidateStatus,
          changedByUserId: actorId,
        },
      });
    });

    return this.getById(candidateId);
  }

  /**
   * Applies a candidate to a job.
   *
   * attempt_number increments across closed applications so a re-application is
   * a new row with its own history rather than a mutation of the old one. The
   * partial unique index on open applications stops a second concurrent apply.
   */
  async applyToJob(candidateId: string, dto: ApplyToJobDto) {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    const applicationId = await this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);
      await this.policy.assertJobAccess(tx, dto.jobRequirementId);

      const candidate = await this.loadCandidateRow(tx, candidateId);

      if (!candidate.consent_given) {
        throw new ConflictException(
          "Record the candidate consent before applying them to a job.",
        );
      }

      if (
        TERMINAL_CANDIDATE_STATUSES.includes(
          candidate.candidate_status as CandidateStatus,
        )
      ) {
        throw new ConflictException(
          `A ${candidate.candidate_status.toLowerCase()} candidate cannot be applied to a job.`,
        );
      }

      const job = await tx.$queryRaw<
        Array<{ job_status: string; job_title: string }>
      >`
        SELECT job_status, job_title FROM rms.job_requirements
         WHERE id = ${dto.jobRequirementId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
      `;

      if (!job[0]) throw new NotFoundException("Job");
      if (job[0].job_status !== "OPEN") {
        throw new ConflictException(
          "Candidates can only be applied to an open job.",
        );
      }

      const open = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM rms.candidate_job_applications
         WHERE candidate_id = ${candidateId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND job_requirement_id = ${dto.jobRequirementId}::uuid
           AND is_deleted = FALSE
           AND application_status <> ALL(${[...CLOSED_APPLICATION_STATUSES]}::text[])
         LIMIT 1
      `;

      if (open[0]) {
        throw new ConflictException(
          "This candidate already has an open application for this job.",
        );
      }

      const attempts = await tx.$queryRaw<Array<{ next_attempt: number }>>`
        SELECT COALESCE(max(attempt_number), 0) + 1 AS next_attempt
          FROM rms.candidate_job_applications
         WHERE candidate_id = ${candidateId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND job_requirement_id = ${dto.jobRequirementId}::uuid
      `;

      if (dto.assignedRecruiterUserId) {
        await this.policy.assertAssignableUsers(
          tx,
          [dto.assignedRecruiterUserId],
          "RECRUITER",
        );
      }
      if (dto.assignedHrUserId) {
        await this.policy.assertAssignableUsers(
          tx,
          [dto.assignedHrUserId],
          "HR",
        );
      }

      const access = await this.salary.forJob(tx, dto.jobRequirementId);
      if (dto.expectedCtcOverride !== undefined && !access.canUpdate) {
        throw new ForbiddenException(
          "You are not permitted to record an expected package for this job.",
        );
      }

      const newId = randomUUID();

      await tx.$executeRaw`
        INSERT INTO rms.candidate_job_applications
               (id, tenant_id, candidate_id, job_requirement_id, application_reference_number,
                application_status, current_stage, attempt_number,
                assigned_recruiter_user_id, assigned_hr_user_id,
                expected_ctc_override, recruiter_notes, created_by)
        VALUES (${newId}::uuid, ${tenantId}::uuid, ${candidateId}::uuid,
                ${dto.jobRequirementId}::uuid,
                app.next_reference_number('APP', ${tenantId}::uuid),
                'APPLIED', 'SCREENING', ${attempts[0]?.next_attempt ?? 1},
                ${dto.assignedRecruiterUserId ?? null}::uuid, ${dto.assignedHrUserId ?? null}::uuid,
                ${access.canUpdate ? (dto.expectedCtcOverride ?? null) : null},
                ${dto.recruiterNotes ?? null}, ${actorId}::uuid)
      `;

      // Moving a brand new candidate to ACTIVE reflects that they are now in a
      // live pipeline; an already-progressing candidate is left alone.
      if (candidate.candidate_status === "NEW") {
        await tx.$executeRaw`
          UPDATE rms.candidates SET candidate_status = 'ACTIVE', updated_by = ${actorId}::uuid
           WHERE id = ${candidateId}::uuid
             AND tenant_id = ${tenantId}::uuid
        `;
      }

      await tx.$executeRaw`
        INSERT INTO rms.candidate_status_history
               (tenant_id, candidate_id, candidate_job_application_id, previous_status,
                new_status, new_stage, reason, changed_by)
        VALUES (${tenantId}::uuid, ${candidateId}::uuid, ${newId}::uuid,
                ${candidate.candidate_status}, 'ACTIVE', 'SCREENING',
                ${`Applied to ${job[0].job_title}`}, ${actorId}::uuid)
      `;

      await this.audit.record(tx, {
        action: "candidate.applied_to_job",
        entityType: "candidate_job_application",
        entityId: newId,
        entityLabel: job[0].job_title,
        after: { candidateId, jobRequirementId: dto.jobRequirementId },
      });

      await this.outbox.publish(tx, {
        eventType: DOMAIN_EVENTS.CANDIDATE_APPLIED_TO_JOB,
        aggregateType: "candidate_job_application",
        aggregateId: newId,
        payload: {
          candidateId,
          jobRequirementId: dto.jobRequirementId,
          candidateJobApplicationId: newId,
        },
      });

      return newId;
    });

    return this.getApplication(applicationId);
  }

  async listApplications(candidateId: string) {
    const tenantId = this.context.requireTenantId();
    return this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);

      const rows = await tx.$queryRaw<ApplicationRow[]>`
        SELECT a.*, c.full_name AS candidate_name, j.job_title, j.job_reference_number,
               (SELECT i.id FROM rms.interviews i
                 WHERE i.candidate_job_application_id = a.id
                   AND i.tenant_id = a.tenant_id
                   AND i.is_deleted = FALSE
                 ORDER BY i.created_at DESC LIMIT 1) AS latest_interview_id,
               (SELECT i.interview_status FROM rms.interviews i
                 WHERE i.candidate_job_application_id = a.id
                   AND i.tenant_id = a.tenant_id
                   AND i.is_deleted = FALSE
                 ORDER BY i.created_at DESC LIMIT 1) AS latest_interview_status,
               (SELECT i.score_percentage FROM rms.interviews i
                 WHERE i.candidate_job_application_id = a.id
                   AND i.tenant_id = a.tenant_id
                   AND i.is_deleted = FALSE
                 ORDER BY i.created_at DESC LIMIT 1) AS latest_score_percentage,
               (SELECT e.overall_rating FROM rms.candidate_evaluations e
                 WHERE e.interview_id = (SELECT i.id FROM rms.interviews i
                   WHERE i.candidate_job_application_id = a.id
                     AND i.tenant_id = a.tenant_id
                     AND i.is_deleted = FALSE
                   ORDER BY i.created_at DESC LIMIT 1)
                   AND e.tenant_id = a.tenant_id
                   AND e.evaluation_status <> 'WITHDRAWN'
                 ORDER BY e.updated_at DESC NULLS LAST, e.created_at DESC LIMIT 1) AS latest_evaluation_overall_rating,
               (SELECT e.recommendation FROM rms.candidate_evaluations e
                 WHERE e.interview_id = (SELECT i.id FROM rms.interviews i
                   WHERE i.candidate_job_application_id = a.id
                     AND i.tenant_id = a.tenant_id
                     AND i.is_deleted = FALSE
                   ORDER BY i.created_at DESC LIMIT 1)
                   AND e.tenant_id = a.tenant_id
                   AND e.evaluation_status <> 'WITHDRAWN'
                 ORDER BY e.updated_at DESC NULLS LAST, e.created_at DESC LIMIT 1) AS latest_evaluation_recommendation
          FROM rms.candidate_job_applications a
          JOIN rms.candidates c
            ON c.id = a.candidate_id
           AND c.tenant_id = a.tenant_id
          JOIN rms.job_requirements j
            ON j.id = a.job_requirement_id
           AND j.tenant_id = a.tenant_id
         WHERE a.candidate_id = ${candidateId}::uuid
           AND a.tenant_id = ${tenantId}::uuid
           AND a.is_deleted = FALSE
         ORDER BY a.applied_at DESC
      `;

      return rows.map((row) => this.toApplicationSummary(row));
    });
  }

  async getApplication(applicationId: string) {
    const tenantId = this.context.requireTenantId();
    return this.transactions.run(async (tx) => {
      await this.policy.assertApplicationAccess(tx, applicationId);

      const rows = await tx.$queryRaw<ApplicationRow[]>`
        SELECT a.*, c.full_name AS candidate_name, j.job_title, j.job_reference_number,
               (SELECT i.id FROM rms.interviews i
                 WHERE i.candidate_job_application_id = a.id
                   AND i.tenant_id = a.tenant_id
                   AND i.is_deleted = FALSE
                 ORDER BY i.created_at DESC LIMIT 1) AS latest_interview_id,
               (SELECT i.interview_status FROM rms.interviews i
                 WHERE i.candidate_job_application_id = a.id
                   AND i.tenant_id = a.tenant_id
                   AND i.is_deleted = FALSE
                 ORDER BY i.created_at DESC LIMIT 1) AS latest_interview_status,
               (SELECT i.score_percentage FROM rms.interviews i
                 WHERE i.candidate_job_application_id = a.id
                   AND i.tenant_id = a.tenant_id
                   AND i.is_deleted = FALSE
                 ORDER BY i.created_at DESC LIMIT 1) AS latest_score_percentage,
               (SELECT e.overall_rating FROM rms.candidate_evaluations e
                 WHERE e.interview_id = (SELECT i.id FROM rms.interviews i
                   WHERE i.candidate_job_application_id = a.id
                     AND i.tenant_id = a.tenant_id
                     AND i.is_deleted = FALSE
                   ORDER BY i.created_at DESC LIMIT 1)
                   AND e.tenant_id = a.tenant_id
                   AND e.evaluation_status <> 'WITHDRAWN'
                 ORDER BY e.updated_at DESC NULLS LAST, e.created_at DESC LIMIT 1) AS latest_evaluation_overall_rating,
               (SELECT e.recommendation FROM rms.candidate_evaluations e
                 WHERE e.interview_id = (SELECT i.id FROM rms.interviews i
                   WHERE i.candidate_job_application_id = a.id
                     AND i.tenant_id = a.tenant_id
                     AND i.is_deleted = FALSE
                   ORDER BY i.created_at DESC LIMIT 1)
                   AND e.tenant_id = a.tenant_id
                   AND e.evaluation_status <> 'WITHDRAWN'
                 ORDER BY e.updated_at DESC NULLS LAST, e.created_at DESC LIMIT 1) AS latest_evaluation_recommendation
          FROM rms.candidate_job_applications a
          JOIN rms.candidates c
            ON c.id = a.candidate_id
           AND c.tenant_id = a.tenant_id
          JOIN rms.job_requirements j
            ON j.id = a.job_requirement_id
           AND j.tenant_id = a.tenant_id
         WHERE a.id = ${applicationId}::uuid
           AND a.tenant_id = ${tenantId}::uuid
           AND a.is_deleted = FALSE
      `;

      const row = rows[0];
      if (!row) throw new NotFoundException("Application");
      return this.toApplicationSummary(row);
    });
  }

  async updateApplication(applicationId: string, dto: UpdateApplicationDto) {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    await this.transactions.run(async (tx) => {
      await this.policy.assertApplicationAccess(tx, applicationId);

      const rows = await tx.$queryRaw<ApplicationRow[]>`
        SELECT * FROM rms.candidate_job_applications
         WHERE id = ${applicationId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
      `;
      const existing = rows[0];
      if (!existing) throw new NotFoundException("Application");

      const nextStatus = (dto.applicationStatus ??
        existing.application_status) as ApplicationStatus;

      if (nextStatus === "REJECTED" && !dto.rejectionReason) {
        throw new ValidationException([
          {
            field: "rejectionReason",
            message: "A reason is required when rejecting a candidate.",
          },
        ]);
      }

      if (
        CLOSED_APPLICATION_STATUSES.includes(
          existing.application_status as ApplicationStatus,
        ) &&
        nextStatus !== existing.application_status
      ) {
        throw new ConflictException(
          "This application is closed and cannot be reopened.",
        );
      }

      if (dto.assignedRecruiterUserId) {
        await this.policy.assertAssignableUsers(
          tx,
          [dto.assignedRecruiterUserId],
          "RECRUITER",
        );
      }
      if (dto.assignedHrUserId) {
        await this.policy.assertAssignableUsers(
          tx,
          [dto.assignedHrUserId],
          "HR",
        );
      }

      const closing = CLOSED_APPLICATION_STATUSES.includes(nextStatus);

      const updated = await tx.$executeRaw`
        UPDATE rms.candidate_job_applications
           SET application_status         = ${nextStatus},
               current_stage              = ${dto.currentStage ?? (closing ? "CLOSED" : existing.current_stage)},
               assigned_recruiter_user_id = COALESCE(${dto.assignedRecruiterUserId ?? null}::uuid, assigned_recruiter_user_id),
               assigned_hr_user_id        = COALESCE(${dto.assignedHrUserId ?? null}::uuid, assigned_hr_user_id),
               rejection_reason           = ${dto.rejectionReason ?? null},
               recruiter_notes            = COALESCE(${dto.recruiterNotes ?? null}, recruiter_notes),
               screened_at    = CASE WHEN ${nextStatus === "SCREENING"}   AND screened_at    IS NULL THEN now() ELSE screened_at END,
               shortlisted_at = CASE WHEN ${nextStatus === "SHORTLISTED"} AND shortlisted_at IS NULL THEN now() ELSE shortlisted_at END,
               rejected_at    = CASE WHEN ${nextStatus === "REJECTED"}    AND rejected_at    IS NULL THEN now() ELSE rejected_at END,
               withdrawn_at   = CASE WHEN ${nextStatus === "WITHDRAWN"}   AND withdrawn_at   IS NULL THEN now() ELSE withdrawn_at END,
               closed_at      = CASE WHEN ${closing} AND closed_at IS NULL THEN now() ELSE closed_at END,
               updated_by                 = ${actorId}::uuid
         WHERE id = ${applicationId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
           AND version = ${dto.version}
      `;

      if (updated === 0) throw new ConcurrencyException("application");

      await tx.$executeRaw`
        INSERT INTO rms.candidate_status_history
               (tenant_id, candidate_id, candidate_job_application_id, previous_status,
                new_status, previous_stage, new_stage, reason, changed_by)
        VALUES (${this.context.requireTenantId()}::uuid, ${existing.candidate_id}::uuid,
                ${applicationId}::uuid, ${existing.application_status}, ${nextStatus},
                ${existing.current_stage}, ${dto.currentStage ?? existing.current_stage},
                ${dto.rejectionReason ?? null}, ${actorId}::uuid)
      `;

      await this.audit.record(tx, {
        action: "application.updated",
        entityType: "candidate_job_application",
        entityId: applicationId,
        before: {
          applicationStatus: existing.application_status,
          currentStage: existing.current_stage,
        },
        after: {
          applicationStatus: nextStatus,
          currentStage: dto.currentStage ?? null,
        },
      });
    });

    return this.getApplication(applicationId);
  }

  async listStatusHistory(
    candidateId: string,
  ): Promise<CandidateStatusHistoryEntry[]> {
    const tenantId = this.context.requireTenantId();
    return this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);

      const rows = await tx.$queryRaw<
        Array<{
          id: string;
          previous_status: string | null;
          new_status: string;
          previous_stage: string | null;
          new_stage: string | null;
          reason: string | null;
          comments: string | null;
          changed_by: string | null;
          changed_by_name: string | null;
          changed_at: Date;
        }>
      >`
        SELECT h.id, h.previous_status, h.new_status, h.previous_stage, h.new_stage,
               h.reason, h.comments, h.changed_by,
               COALESCE(u.display_name, u.first_name || ' ' || u.last_name) AS changed_by_name,
               h.changed_at
          FROM rms.candidate_status_history h
          LEFT JOIN rms.users u
            ON u.id = h.changed_by
           AND u.tenant_id = h.tenant_id
         WHERE h.candidate_id = ${candidateId}::uuid
           AND h.tenant_id = ${tenantId}::uuid
         ORDER BY h.changed_at DESC
         LIMIT 200
      `;

      return rows.map((row) => ({
        id: row.id,
        previousStatus: row.previous_status,
        newStatus: row.new_status,
        previousStage: row.previous_stage,
        newStage: row.new_stage,
        reason: row.reason,
        comments: row.comments,
        changedBy: row.changed_by,
        changedByName: row.changed_by_name,
        changedAt: row.changed_at.toISOString(),
      }));
    });
  }

  /**
   * Links an already-uploaded file asset to the candidate.
   *
   * The upload itself goes through the files module, which validates the
   * content type and size against the allowlist; this only records the
   * association once the asset is confirmed.
   */
  async attachDocument(candidateId: string, dto: AttachDocumentDto) {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    await this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);

      const asset = await tx.$queryRaw<
        Array<{ id: string; upload_status: string }>
      >`
        SELECT id, upload_status FROM rms.file_assets
         WHERE id = ${dto.fileAssetId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
      `;

      if (!asset[0]) throw new NotFoundException("File");
      if (asset[0].upload_status !== "CONFIRMED") {
        throw new ConflictException("The upload has not finished yet.");
      }

      // Only one document of each type stays current, so the candidate profile
      // always shows the latest resume without deleting the history.
      await tx.$executeRaw`
        UPDATE rms.candidate_documents
           SET is_current = FALSE, updated_by = ${actorId}::uuid
         WHERE candidate_id = ${candidateId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND document_type = ${dto.documentType}
           AND is_deleted = FALSE
      `;

      await tx.$executeRaw`
        INSERT INTO rms.candidate_documents
               (tenant_id, candidate_id, file_asset_id, document_type, title,
                is_current, uploaded_by, created_by)
        VALUES (${tenantId}::uuid, ${candidateId}::uuid, ${dto.fileAssetId}::uuid,
                ${dto.documentType}, ${dto.title ?? null}, TRUE, ${actorId}::uuid, ${actorId}::uuid)
      `;

      if (dto.documentType === "RESUME") {
        await tx.$executeRaw`
          UPDATE rms.candidates
             SET resume_file_asset_id = ${dto.fileAssetId}::uuid, updated_by = ${actorId}::uuid
             WHERE id = ${candidateId}::uuid
               AND tenant_id = ${tenantId}::uuid
        `;
      }

      await this.audit.record(tx, {
        action: "candidate.document_attached",
        entityType: "candidate",
        entityId: candidateId,
        after: { documentType: dto.documentType, fileAssetId: dto.fileAssetId },
      });
    });

    return this.getById(candidateId);
  }

  async softDelete(candidateId: string): Promise<void> {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();

    await this.transactions.run(async (tx) => {
      await this.policy.assertCandidateAccess(tx, candidateId);
      const existing = await this.loadCandidateRow(tx, candidateId);

      const openApplications = await tx.$queryRaw<Array<{ count: string }>>`
        SELECT count(*)::text AS count
          FROM rms.candidate_job_applications
         WHERE candidate_id = ${candidateId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
           AND application_status <> ALL(${[...CLOSED_APPLICATION_STATUSES]}::text[])
      `;

      if (Number(openApplications[0]?.count ?? 0) > 0) {
        throw new ConflictException(
          "Close the open applications for this candidate before deleting the record.",
        );
      }

      await tx.$executeRaw`
        UPDATE rms.candidates
           SET is_deleted = TRUE, deleted_by = ${actorId}::uuid
         WHERE id = ${candidateId}::uuid
           AND tenant_id = ${tenantId}::uuid
           AND is_deleted = FALSE
      `;

      for (const table of [
        "candidate_skills",
        "candidate_documents",
        "candidate_addresses",
      ]) {
        // Fixed literal list; never derived from request data.
        await tx.$executeRawUnsafe(
          `UPDATE rms.${table} SET is_deleted = TRUE, deleted_by = $1::uuid
            WHERE candidate_id = $2::uuid AND tenant_id = $3::uuid AND is_deleted = FALSE`,
          actorId,
          candidateId,
          tenantId,
        );
      }

      await this.audit.record(tx, {
        action: "candidate.soft_deleted",
        entityType: "candidate",
        entityId: candidateId,
        entityLabel:
          existing.full_name ?? `${existing.first_name} ${existing.last_name}`,
        isSensitiveAccess: true,
      });
    });
  }

  // ---------------------------------------------------------------------------
  // helpers
  // ---------------------------------------------------------------------------

  private isTenantWide(): boolean {
    return this.context.principal?.roles.includes("COMPANY_ADMIN") ?? false;
  }

  private holdsSalaryUpdate(): boolean {
    return (
      this.context.principal?.permissions.has(PERMISSIONS.SALARY_UPDATE) ??
      false
    );
  }

  private assertExperienceCoherent(dto: CreateCandidateDto): void {
    if (dto.relevantExperienceYears > dto.totalExperienceYears) {
      throw new ValidationException([
        {
          field: "relevantExperienceYears",
          message: "Relevant experience cannot exceed total experience.",
        },
      ]);
    }
  }

  private async assertNotDuplicate(
    tx: TenantTx,
    email: string,
    mobileNumber: string,
    excludeId: string | null,
  ): Promise<void> {
    const tenantId = this.context.requireTenantId();
    const rows = await tx.$queryRaw<
      Array<{ id: string; matched_email: boolean }>
    >`
      SELECT id, email_normalized = lower(btrim(${email})) AS matched_email
        FROM rms.candidates
       WHERE tenant_id = ${tenantId}::uuid
         AND is_deleted = FALSE
         AND (${excludeId}::uuid IS NULL OR id <> ${excludeId}::uuid)
         AND ( email_normalized = lower(btrim(${email}))
            OR mobile_normalized = regexp_replace(${mobileNumber}, '[^0-9]', '', 'g') )
       LIMIT 1
    `;

    const match = rows[0];
    if (match) {
      throw new DuplicateCandidateException(
        match.matched_email ? "email" : "mobile",
        match.id,
      );
    }
  }

  private async replaceCurrentAddress(
    tx: TenantTx,
    candidateId: string,
    address: string | null,
    actorId: string | null,
  ): Promise<void> {
    const tenantId = this.context.requireTenantId();
    await tx.$executeRaw`
      UPDATE rms.candidate_addresses
         SET is_deleted = TRUE, deleted_at = now(), deleted_by = ${actorId}::uuid,
             updated_at = now(), updated_by = ${actorId}::uuid
       WHERE tenant_id = ${tenantId}::uuid
         AND candidate_id = ${candidateId}::uuid
         AND address_type = 'CURRENT'
         AND is_deleted = FALSE
    `;

    const trimmedAddress = address?.trim();
    if (!trimmedAddress) return;

    await tx.$executeRaw`
      INSERT INTO rms.candidate_addresses
             (tenant_id, candidate_id, address_type, address_line1, created_by)
      VALUES (${tenantId}::uuid, ${candidateId}::uuid, 'CURRENT',
              ${trimmedAddress}, ${actorId}::uuid)
    `;
  }

  private async replaceSkills(
    tx: TenantTx,
    candidateId: string,
    skills: NonNullable<CreateCandidateDto["skills"]>,
    actorId: string | null,
  ): Promise<void> {
    const tenantId = this.context.requireTenantId();

    await tx.$executeRaw`
      UPDATE rms.candidate_skills
         SET is_deleted = TRUE, deleted_by = ${actorId}::uuid
       WHERE candidate_id = ${candidateId}::uuid
         AND tenant_id = ${tenantId}::uuid
         AND is_deleted = FALSE
    `;

    for (const skill of skills) {
      await tx.$executeRaw`
        INSERT INTO rms.candidate_skills
               (tenant_id, candidate_id, skill_name, technology_entry_id, experience_years,
                proficiency_level, is_primary, last_used_year, created_by)
        VALUES (${tenantId}::uuid, ${candidateId}::uuid, ${skill.skillName},
                ${skill.technologyEntryId ?? null}::uuid, ${skill.experienceYears ?? null},
                ${skill.proficiencyLevel ?? null}, ${skill.isPrimary ?? false},
                ${skill.lastUsedYear ?? null}, ${actorId}::uuid)
      `;
    }
  }

  private async loadCandidateRow(
    tx: TenantTx,
    candidateId: string,
  ): Promise<CandidateRow> {
    const tenantId = this.context.requireTenantId();
    const rows = await tx.$queryRaw<CandidateRow[]>`
      SELECT c.id,
             c.candidate_reference_number,
             c.first_name,
             c.middle_name,
             c.last_name,
             c.full_name,
             c.email,
             c.alternate_email,
             c.date_of_birth,
             c.blood_group,
             (SELECT a.address_line1
                FROM rms.candidate_addresses a
               WHERE a.tenant_id = c.tenant_id
                 AND a.candidate_id = c.id
                 AND a.address_type = 'CURRENT'
                 AND a.is_deleted = FALSE
               ORDER BY a.created_at DESC
               LIMIT 1) AS address,
             c.mobile_number,
             c.mobile_country_code,
             c.employee_id,
             c.laptop_serial_number,
             c.emergency_contact_name,
             c.emergency_contact_relationship,
             c.emergency_contact_number,
             c.bank_account_holder_name,
             c.bank_name,
             c.bank_branch_name,
             c.bank_account_number,
             c.bank_ifsc_code,
             c.employee_signature,
             c.employee_declaration_date,
             c.employee_information_confirmed,
             c.current_company,
             c.current_position,
             c.current_ctc,
             c.expected_ctc,
             c.ctc_currency_code,
             c.total_experience_years,
             c.relevant_experience_years,
             c.notice_period_days,
             c.last_working_date,
             c.ready_to_relocate,
             c.preferred_locations,
             c.highest_qualification,
             c.linkedin_url,
             c.portfolio_url,
             c.source,
             c.source_details,
             c.candidate_status,
             c.recruiter_notes,
             c.owner_user_id,
             c.resume_file_asset_id,
             c.consent_given,
             c.consent_given_at,
             c.created_at,
             c.created_by,
             c.updated_at,
             c.updated_by,
             c.version,
             (SELECT count(*)::text FROM rms.candidate_job_applications a
               WHERE a.tenant_id = c.tenant_id
                 AND a.candidate_id = c.id
                 AND a.is_deleted = FALSE) AS application_count,
             ARRAY(SELECT s.skill_name FROM rms.candidate_skills s
                    WHERE s.tenant_id = c.tenant_id
                      AND s.candidate_id = c.id
                      AND s.is_deleted = FALSE
                      AND s.is_primary = TRUE
                    ORDER BY s.skill_name) AS primary_skills
        FROM rms.candidates c
       WHERE c.id = ${candidateId}::uuid
         AND c.tenant_id = ${tenantId}::uuid
         AND c.is_deleted = FALSE
    `;

    const row = rows[0];
    if (!row) throw new NotFoundException("Candidate", { candidateId });
    return row;
  }

  private async loadDetail(
    tx: TenantTx,
    candidateId: string,
  ): Promise<CandidateDetail> {
    const row = await this.loadCandidateRow(tx, candidateId);
    const access = await this.salary.forCandidate(tx, candidateId);

    const skills = await tx.$queryRaw<
      Array<{
        id: string;
        skill_name: string;
        experience_years: unknown;
        proficiency_level: string | null;
        is_primary: boolean;
      }>
    >`
      SELECT id, skill_name, experience_years, proficiency_level, is_primary
        FROM rms.candidate_skills
       WHERE tenant_id = ${this.context.requireTenantId()}::uuid
         AND candidate_id = ${candidateId}::uuid
         AND is_deleted = FALSE
       ORDER BY is_primary DESC, skill_name
    `;

    const documents = await tx.$queryRaw<
      Array<{
        id: string;
        document_type: string;
        title: string | null;
        original_file_name: string;
        size_bytes: bigint | number | null;
        uploaded_at: Date;
        is_current: boolean;
      }>
    >`
      SELECT d.id, d.document_type, d.title, f.original_file_name, f.size_bytes, d.uploaded_at, d.is_current
        FROM rms.candidate_documents d
        JOIN rms.file_assets f
          ON f.id = d.file_asset_id
         AND f.tenant_id = d.tenant_id
       WHERE d.tenant_id = ${this.context.requireTenantId()}::uuid
         AND d.candidate_id = ${candidateId}::uuid
         AND d.is_deleted = FALSE
       ORDER BY d.uploaded_at DESC
    `;

    return {
      ...this.toSummary(row, access),
      firstName: row.first_name,
      middleName: row.middle_name,
      lastName: row.last_name,
      dateOfBirth: row.date_of_birth?.toISOString().slice(0, 10) ?? null,
      bloodGroup: row.blood_group,
      address: row.address,
      alternateEmail: row.alternate_email,
      mobileCountryCode: row.mobile_country_code,
      employeeId: row.employee_id,
      laptopSerialNumber: row.laptop_serial_number,
      emergencyContactName: row.emergency_contact_name,
      emergencyContactRelationship: row.emergency_contact_relationship,
      emergencyContactNumber: row.emergency_contact_number,
      bankAccountHolderName: row.bank_account_holder_name,
      bankName: row.bank_name,
      bankBranchName: row.bank_branch_name,
      bankAccountNumber: row.bank_account_number,
      bankIfscCode: row.bank_ifsc_code,
      employeeSignature: row.employee_signature,
      employeeDeclarationDate:
        row.employee_declaration_date?.toISOString().slice(0, 10) ?? null,
      employeeInformationConfirmed: row.employee_information_confirmed,
      preferredLocations: row.preferred_locations ?? [],
      highestQualification: row.highest_qualification,
      linkedinUrl: row.linkedin_url,
      portfolioUrl: row.portfolio_url,
      source: row.source,
      sourceDetails: row.source_details,
      lastWorkingDate: row.last_working_date
        ? row.last_working_date.toISOString().slice(0, 10)
        : null,
      recruiterNotes: row.recruiter_notes,
      consentGiven: row.consent_given,
      consentGivenAt: row.consent_given_at?.toISOString() ?? null,
      skills: skills.map((skill) => ({
        id: skill.id,
        skillName: skill.skill_name,
        experienceYears: toNumber(skill.experience_years),
        proficiencyLevel: skill.proficiency_level,
        isPrimary: skill.is_primary,
      })),
      documents: documents.map((doc) => ({
        id: doc.id,
        documentType: doc.document_type,
        title: doc.title,
        fileName: doc.original_file_name,
        sizeBytes: doc.size_bytes === null ? null : Number(doc.size_bytes),
        uploadedAt: doc.uploaded_at.toISOString(),
        isCurrent: doc.is_current,
      })),
      createdAt: row.created_at.toISOString(),
      createdBy: row.created_by,
      updatedAt: row.updated_at?.toISOString() ?? null,
      updatedBy: row.updated_by,
      version: row.version,
    };
  }

  /** The compensation key is added only when the caller passes the salary check. */
  private toSummary(row: CandidateRow, access: SalaryAccess): CandidateSummary {
    const summary: CandidateSummary = {
      id: row.id,
      candidateReferenceNumber: row.candidate_reference_number,
      fullName: row.full_name ?? `${row.first_name} ${row.last_name}`,
      email: row.email,
      mobileNumber: row.mobile_number,
      currentCompany: row.current_company,
      currentPosition: row.current_position,
      totalExperienceYears: toNumber(row.total_experience_years) ?? 0,
      relevantExperienceYears: toNumber(row.relevant_experience_years) ?? 0,
      noticePeriodDays: row.notice_period_days,
      readyToRelocate: row.ready_to_relocate,
      candidateStatus: row.candidate_status as CandidateStatus,
      primarySkills: row.primary_skills ?? [],
      ownerUserId: row.owner_user_id,
      hasResume: Boolean(row.resume_file_asset_id),
      applicationCount: Number(row.application_count ?? 0),
      hasOpenApplications: row.has_open_applications,
      latestEvaluationOverallRating: toNumber(
        row.latest_evaluation_overall_rating,
      ),
      latestEvaluationRecommendation:
        row.latest_evaluation_recommendation ?? null,
    };

    if (access.canView) {
      summary.compensation = {
        currentCtc: toNumber(row.current_ctc),
        expectedCtc: toNumber(row.expected_ctc),
        currencyCode: row.ctc_currency_code,
      };
    }

    return summary;
  }

  private toApplicationSummary(
    row: ApplicationRow,
  ): CandidateApplicationSummary {
    return {
      id: row.id,
      applicationReferenceNumber: row.application_reference_number,
      candidateId: row.candidate_id,
      candidateName: row.candidate_name ?? "",
      jobRequirementId: row.job_requirement_id,
      jobTitle: row.job_title ?? "",
      jobReferenceNumber: row.job_reference_number ?? "",
      applicationStatus: row.application_status as ApplicationStatus,
      currentStage: row.current_stage as ApplicationStage,
      attemptNumber: row.attempt_number,
      appliedAt: row.applied_at.toISOString(),
      assignedRecruiterUserId: row.assigned_recruiter_user_id,
      assignedHrUserId: row.assigned_hr_user_id,
      recruiterNotes: row.recruiter_notes,
      version: row.version,
      latestInterviewId: row.latest_interview_id ?? null,
      latestInterviewStatus: row.latest_interview_status ?? null,
      latestScorePercentage: toNumber(row.latest_score_percentage),
      latestEvaluationOverallRating: toNumber(
        row.latest_evaluation_overall_rating,
      ),
      latestEvaluationRecommendation:
        row.latest_evaluation_recommendation ?? null,
    };
  }
}

interface ApplicationRow {
  id: string;
  candidate_id: string;
  job_requirement_id: string;
  application_reference_number: string;
  application_status: string;
  current_stage: string;
  attempt_number: number;
  assigned_recruiter_user_id: string | null;
  assigned_hr_user_id: string | null;
  recruiter_notes: string | null;
  applied_at: Date;
  version: number;
  candidate_name?: string | null;
  job_title?: string | null;
  job_reference_number?: string | null;
  latest_interview_id?: string | null;
  latest_interview_status?: string | null;
  latest_score_percentage?: unknown;
  latest_evaluation_overall_rating?: unknown;
  latest_evaluation_recommendation?: string | null;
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
