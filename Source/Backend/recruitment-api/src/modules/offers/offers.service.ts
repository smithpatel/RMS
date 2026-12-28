import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TenantTransactionService, type TenantTx } from '../../common/database/tenant-transaction.service';
import { ConflictException, NotFoundException } from '../../common/errors';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { ResourcePolicyService } from '../authorization/resource-policy.service';
import type { ChangeOfferStatusDto, CreateOfferDto } from './dto/offer.dto';

@Injectable()
export class OffersService {
  constructor(private readonly transactions: TenantTransactionService, private readonly context: RequestContextService, private readonly policy: ResourcePolicyService) {}

  async list() {
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`
        SELECT o.id, o.offer_reference_number, o.offer_status, o.annual_ctc, o.currency_code,
               o.proposed_joining_date, o.offer_valid_until, c.first_name, c.last_name, j.job_title
          FROM rms.offer_letters o
          JOIN rms.candidates c ON c.id = o.candidate_id
          JOIN rms.job_requirements j ON j.id = o.job_requirement_id
         WHERE o.is_deleted = FALSE
         ORDER BY o.created_at DESC
         LIMIT 100
      `;
      return rows.map((row) => ({
        id: String(row.id),
        offerReferenceNumber: String(row.offer_reference_number),
        candidateName: `${String(row.first_name)} ${String(row.last_name ?? '')}`.trim(),
        jobTitle: String(row.job_title),
        offerStatus: String(row.offer_status),
        annualCtc: Number(row.annual_ctc),
        currencyCode: String(row.currency_code),
        proposedJoiningDate: row.proposed_joining_date instanceof Date ? row.proposed_joining_date.toISOString().slice(0, 10) : null,
        offerValidUntil: row.offer_valid_until instanceof Date ? row.offer_valid_until.toISOString().slice(0, 10) : null,
      }));
    });
  }

  async create(dto: CreateOfferDto) {
    const tenantId = this.context.requireTenantId(); const actorId = this.context.userId;
    const id = randomUUID();
    await this.transactions.run(async (tx) => {
      await this.policy.assertApplicationAccess(tx, dto.candidateJobApplicationId);
      const application = await tx.$queryRaw<Array<{ candidate_id: string; job_requirement_id: string }>>`SELECT candidate_id, job_requirement_id FROM rms.candidate_job_applications WHERE id = ${dto.candidateJobApplicationId}::uuid AND is_deleted = FALSE`;
      if (!application[0]) throw new NotFoundException('Application');
      const open = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM rms.offer_letters WHERE candidate_job_application_id = ${dto.candidateJobApplicationId}::uuid AND offer_status NOT IN ('DECLINED','WITHDRAWN','EXPIRED') AND is_deleted = FALSE`;
      if (open[0]) throw new ConflictException('An active offer already exists for this application.');
      await tx.$executeRaw`INSERT INTO rms.offer_letters (id, tenant_id, candidate_job_application_id, candidate_id, job_requirement_id, offer_reference_number, offer_status, designation, department, work_mode, work_location, annual_ctc, currency_code, proposed_joining_date, offer_valid_until, probation_months, rendered_subject, rendered_body, prepared_by, created_by) VALUES (${id}::uuid, ${tenantId}::uuid, ${dto.candidateJobApplicationId}::uuid, ${application[0].candidate_id}::uuid, ${application[0].job_requirement_id}::uuid, app.next_reference_number('OFR', ${tenantId}::uuid), 'DRAFT', ${dto.designation}, ${dto.department ?? null}, ${dto.workMode ?? null}, ${dto.workLocation ?? null}, ${dto.annualCtc}, ${dto.currencyCode.toUpperCase()}, ${dto.proposedJoiningDate ?? null}::date, ${dto.offerValidUntil ?? null}::date, ${dto.probationMonths ?? null}, ${dto.renderedSubject ?? null}, ${dto.renderedBody ?? null}, ${actorId}::uuid, ${actorId}::uuid)`;
    });
    return this.getById(id);
  }

  async getById(id: string) { return this.transactions.run((tx) => this.load(tx, id)); }

  async changeStatus(id: string, dto: ChangeOfferStatusDto) {
    const tenantId = this.context.requireTenantId(); const actorId = this.context.userId;
    return this.transactions.run(async (tx) => {
      const current = await this.load(tx, id);
      const allowed: Record<string, string[]> = { DRAFT: ['PENDING_APPROVAL','WITHDRAWN'], PENDING_APPROVAL: ['APPROVED','WITHDRAWN'], APPROVED: ['SENT','WITHDRAWN'], SENT: ['VIEWED','ACCEPTED','DECLINED','EXPIRED'], VIEWED: ['ACCEPTED','DECLINED','EXPIRED'] };
      if (!(allowed[current.offerStatus] ?? []).includes(dto.offerStatus)) throw new ConflictException(`Cannot change offer from ${current.offerStatus} to ${dto.offerStatus}.`);
      await tx.$executeRaw`UPDATE rms.offer_letters SET offer_status = ${dto.offerStatus}, sent_at = CASE WHEN ${dto.offerStatus} = 'SENT' THEN now() ELSE sent_at END, responded_at = CASE WHEN ${dto.offerStatus} IN ('ACCEPTED','DECLINED') THEN now() ELSE responded_at END, response_note = CASE WHEN ${dto.offerStatus} IN ('ACCEPTED','DECLINED') THEN ${dto.note ?? null} ELSE response_note END, updated_by = ${actorId}::uuid WHERE id = ${id}::uuid AND tenant_id = ${tenantId}::uuid`;
      return this.load(tx, id);
    });
  }

  private async load(tx: TenantTx, id: string) {
    const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`SELECT o.*, c.first_name, c.last_name, j.job_title FROM rms.offer_letters o JOIN rms.candidates c ON c.id = o.candidate_id JOIN rms.job_requirements j ON j.id = o.job_requirement_id WHERE o.id = ${id}::uuid AND o.is_deleted = FALSE`;
    if (!rows[0]) throw new NotFoundException('Offer'); const row = rows[0];
    return { id: String(row.id), offerReferenceNumber: String(row.offer_reference_number), candidateId: String(row.candidate_id), candidateName: `${String(row.first_name)} ${String(row.last_name)}`.trim(), jobTitle: String(row.job_title), designation: String(row.designation), offerStatus: String(row.offer_status), onboardingStatus: String(row.onboarding_status), proposedJoiningDate: row.proposed_joining_date instanceof Date ? row.proposed_joining_date.toISOString().slice(0, 10) : null, confirmedJoiningDate: row.confirmed_joining_date instanceof Date ? row.confirmed_joining_date.toISOString().slice(0, 10) : null, offerValidUntil: row.offer_valid_until instanceof Date ? row.offer_valid_until.toISOString().slice(0, 10) : null, sentAt: row.sent_at instanceof Date ? row.sent_at.toISOString() : null, respondedAt: row.responded_at instanceof Date ? row.responded_at.toISOString() : null, compensation: { annualCtc: Number(row.annual_ctc), currencyCode: String(row.currency_code) }, candidateJobApplicationId: String(row.candidate_job_application_id), jobRequirementId: String(row.job_requirement_id), department: row.department as string | null, workMode: row.work_mode as string | null, workLocation: row.work_location as string | null, probationMonths: row.probation_months as number | null, renderedSubject: row.rendered_subject as string | null, renderedBody: row.rendered_body as string | null, pdfFileAssetId: row.pdf_file_asset_id as string | null, offerLetterTemplateId: row.offer_letter_template_id as string | null, preparedBy: row.prepared_by as string | null, approvedBy: row.approved_by as string | null, approvedAt: row.approved_at instanceof Date ? row.approved_at.toISOString() : null, sentBy: row.sent_by as string | null, responseNote: row.response_note as string | null, withdrawalReason: row.withdrawal_reason as string | null, createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date().toISOString(), createdBy: row.created_by as string | null, updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : null, updatedBy: row.updated_by as string | null, version: Number(row.version) };
  }
}
