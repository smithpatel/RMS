import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import Handlebars from 'handlebars';
import PDFDocument from 'pdfkit';
import { TenantTransactionService, type TenantTx } from '../../common/database/tenant-transaction.service';
import { ConflictException, NotFoundException } from '../../common/errors';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { ResourcePolicyService } from '../authorization/resource-policy.service';
import { NotificationQueueService } from '../notifications/notification-queue.service';
import type { ChangeOfferStatusDto, CreateOfferDto, UpsertOfferLetterTemplateDto } from './dto/offer.dto';

@Injectable()
export class OffersService {
  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly context: RequestContextService,
    private readonly policy: ResourcePolicyService,
    private readonly notifications: NotificationQueueService
  ) {}

  async listTemplates() {
    return this.transactions.run((tx) => tx.$queryRaw<Array<Record<string, unknown>>>`
      SELECT id, template_code, name, description, subject_template, body_template,
             is_default, is_active, version
        FROM rms.offer_letter_templates
       WHERE is_deleted = FALSE
       ORDER BY is_default DESC, name ASC
    `);
  }

  async createTemplate(dto: UpsertOfferLetterTemplateDto) {
    const tenantId = this.context.requireTenantId();
    const actorId = this.context.userId;
    const id = randomUUID();
    await this.transactions.run(async (tx) => {
      if (dto.isDefault) {
        await tx.$executeRaw`UPDATE rms.offer_letter_templates SET is_default = FALSE, updated_at = now(), updated_by = ${actorId}::uuid WHERE tenant_id = ${tenantId}::uuid AND is_deleted = FALSE`;
      }
      await tx.$executeRaw`
        INSERT INTO rms.offer_letter_templates
          (id, tenant_id, template_code, name, description, subject_template, body_template,
           template_engine, is_default, is_active, created_by)
        VALUES (${id}::uuid, ${tenantId}::uuid, ${dto.templateCode}, ${dto.name},
          ${dto.description ?? null}, ${dto.subjectTemplate}, ${dto.bodyTemplate},
          'HANDLEBARS', ${dto.isDefault ?? false}, ${dto.isActive ?? true}, ${actorId}::uuid)
      `;
    });
    return this.getTemplate(id);
  }

  async updateTemplate(id: string, dto: UpsertOfferLetterTemplateDto) {
    const tenantId = this.context.requireTenantId();
    const actorId = this.context.userId;
    await this.transactions.run(async (tx) => {
      if (dto.isDefault) {
        await tx.$executeRaw`UPDATE rms.offer_letter_templates SET is_default = FALSE, updated_at = now(), updated_by = ${actorId}::uuid WHERE tenant_id = ${tenantId}::uuid AND id <> ${id}::uuid AND is_deleted = FALSE`;
      }
      const updated = await tx.$executeRaw`
        UPDATE rms.offer_letter_templates
           SET template_code = ${dto.templateCode}, name = ${dto.name},
               description = ${dto.description ?? null}, subject_template = ${dto.subjectTemplate},
               body_template = ${dto.bodyTemplate}, is_default = ${dto.isDefault ?? false},
               is_active = ${dto.isActive ?? true}, updated_at = now(),
               updated_by = ${actorId}::uuid, version = version + 1
         WHERE id = ${id}::uuid AND tenant_id = ${tenantId}::uuid AND is_deleted = FALSE
      `;
      if (updated === 0) throw new NotFoundException('Offer letter template');
    });
    return this.getTemplate(id);
  }

  private async getTemplate(id: string) {
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<Record<string, unknown>>>`
        SELECT id, template_code, name, description, subject_template, body_template,
               is_default, is_active, version
          FROM rms.offer_letter_templates
         WHERE id = ${id}::uuid AND is_deleted = FALSE
      `;
      if (!rows[0]) throw new NotFoundException('Offer letter template');
      return rows[0];
    });
  }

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
      return rows.map((row: Record<string, unknown>) => ({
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
      const application = await tx.$queryRaw<Array<{ candidate_id: string; job_requirement_id: string }>>`
        SELECT candidate_id, job_requirement_id
          FROM rms.candidate_job_applications
         WHERE id = ${dto.candidateJobApplicationId}::uuid AND is_deleted = FALSE
      `;
      if (!application[0]) throw new NotFoundException('Application');
      const open = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM rms.offer_letters WHERE candidate_job_application_id = ${dto.candidateJobApplicationId}::uuid AND offer_status NOT IN ('DECLINED','WITHDRAWN','EXPIRED') AND is_deleted = FALSE`;
      if (open[0]) throw new ConflictException('An active offer already exists for this application.');
      const template = await this.resolveTemplate(tx, dto.offerLetterTemplateId);
      await tx.$executeRaw`
        INSERT INTO rms.offer_letters
          (id, tenant_id, candidate_job_application_id, candidate_id, job_requirement_id,
           offer_letter_template_id, offer_reference_number, offer_status, designation,
           department, work_mode, work_location, annual_ctc, currency_code,
           proposed_joining_date, offer_valid_until, probation_months,
           rendered_subject, rendered_body, prepared_by, created_by)
        VALUES (${id}::uuid, ${tenantId}::uuid, ${dto.candidateJobApplicationId}::uuid,
          ${application[0].candidate_id}::uuid, ${application[0].job_requirement_id}::uuid,
          ${template.id}::uuid, app.next_reference_number('OFR', ${tenantId}::uuid), 'DRAFT',
          ${dto.designation}, ${dto.department ?? null}, ${dto.workMode ?? null},
          ${dto.workLocation ?? null}, ${dto.annualCtc}, ${dto.currencyCode.toUpperCase()},
          ${dto.proposedJoiningDate ?? null}::date, ${dto.offerValidUntil ?? null}::date,
          ${dto.probationMonths ?? null}, ${template.subject_template}, ${template.body_template},
          ${actorId}::uuid, ${actorId}::uuid)
      `;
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
      if (dto.offerStatus === 'SENT') {
        const source = (await tx.$queryRaw`
          SELECT c.email, c.first_name, c.last_name, t.name AS company_name
            FROM rms.offer_letters o
            JOIN rms.candidates c ON c.id = o.candidate_id
            JOIN rms.tenants t ON t.id = o.tenant_id
           WHERE o.id = ${id}::uuid AND o.is_deleted = FALSE
        `) as unknown as Array<{ email: string; first_name: string; last_name: string | null; company_name: string }>;
        if (!source[0]?.email) throw new ConflictException('Candidate email is missing.');
        const candidateName = `${source[0].first_name} ${source[0].last_name ?? ''}`.trim();
        const template = await this.resolveTemplate(tx, current.offerLetterTemplateId);
        const data = {
          candidateFirstName: source[0].first_name,
          candidateName,
          companyName: source[0].company_name,
          designation: current.designation,
          jobTitle: current.jobTitle,
          offerReference: current.offerReferenceNumber,
          offerValidUntil: current.offerValidUntil ?? '',
          annualCtc: String(current.compensation.annualCtc),
          currencyCode: current.compensation.currencyCode,
        };
        const subject = Handlebars.compile(template.subject_template)(data);
        const body = Handlebars.compile(template.body_template)(data);
        const pdf = await this.renderOfferPdf(subject, body);
        const pdfFileName = `offer-letter-${current.offerReferenceNumber}.pdf`;
        await this.notifications.queue(tx, {
          templateCode: 'OFFER_LETTER_NOTIFICATION',
          recipientCandidateId: current.candidateId,
          recipientAddress: source[0].email,
          recipientDisplayName: candidateName,
          templateData: {
            candidateFirstName: source[0].first_name,
            companyName: source[0].company_name,
            offerLetterSubject: subject,
            offerLetterBody: body,
            offerValidUntil: current.offerValidUntil ?? '',
            offerLetterPdfBase64: pdf.toString('base64'),
            offerLetterFileName: pdfFileName,
          },
          relatedEntityType: 'offer_letter',
          relatedEntityId: id,
        });
      }
      return this.load(tx, id);
    });
  }

  private async renderOfferPdf(subject: string, body: string): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const document = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
      document.fontSize(18).text(subject, { align: 'center' });
      document.moveDown();
      document.fontSize(11).text(body, { lineGap: 4 });
      document.end();
    });
  }

  private async resolveTemplate(tx: TenantTx, templateId?: string | null) {
    const tenantId = this.context.requireTenantId();
    const rows = await tx.$queryRaw<Array<{ id: string; subject_template: string; body_template: string }>>`
      SELECT id, subject_template, body_template
        FROM rms.offer_letter_templates
       WHERE tenant_id = ${tenantId}::uuid
         AND is_deleted = FALSE
         AND is_active = TRUE
         AND (${templateId}::uuid IS NULL OR id = ${templateId}::uuid)
       ORDER BY CASE WHEN ${templateId}::uuid IS NOT NULL THEN 0 ELSE 1 END,
                is_default DESC, created_at ASC
       LIMIT 1
    `;
    if (rows[0]) return rows[0];
    const id = randomUUID();
    await tx.$executeRaw`
      INSERT INTO rms.offer_letter_templates
        (id, tenant_id, template_code, name, subject_template, body_template,
         template_engine, is_default, is_active, created_by)
      VALUES (${id}::uuid, ${tenantId}::uuid, 'DEFAULT_OFFER_LETTER',
        'Default offer letter',
        'Offer letter - {{designation}}',
        E'Hello {{candidateName}},\n\nWe are pleased to offer you the position of {{designation}} at {{companyName}}.\n\nCompensation: {{currencyCode}} {{annualCtc}}\nOffer reference: {{offerReference}}\n\nPlease respond by {{offerValidUntil}}.\n\nRegards,\n{{companyName}}',
        'HANDLEBARS', TRUE, TRUE, ${this.context.userId}::uuid)
    `;
    return {
      id,
      subject_template: 'Offer letter - {{designation}}',
      body_template: 'Hello {{candidateName}},\n\nWe are pleased to offer you the position of {{designation}} at {{companyName}}.\n\nCompensation: {{currencyCode}} {{annualCtc}}\nOffer reference: {{offerReference}}\n\nPlease respond by {{offerValidUntil}}.\n\nRegards,\n{{companyName}}',
    };
  }

  private async load(tx: TenantTx, id: string) {
    const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`SELECT o.*, c.first_name, c.last_name, j.job_title FROM rms.offer_letters o JOIN rms.candidates c ON c.id = o.candidate_id JOIN rms.job_requirements j ON j.id = o.job_requirement_id WHERE o.id = ${id}::uuid AND o.is_deleted = FALSE`;
    if (!rows[0]) throw new NotFoundException('Offer'); const row = rows[0];
    return { id: String(row.id), offerReferenceNumber: String(row.offer_reference_number), candidateId: String(row.candidate_id), candidateName: `${String(row.first_name)} ${String(row.last_name)}`.trim(), jobTitle: String(row.job_title), designation: String(row.designation), offerStatus: String(row.offer_status), onboardingStatus: String(row.onboarding_status), proposedJoiningDate: row.proposed_joining_date instanceof Date ? row.proposed_joining_date.toISOString().slice(0, 10) : null, confirmedJoiningDate: row.confirmed_joining_date instanceof Date ? row.confirmed_joining_date.toISOString().slice(0, 10) : null, offerValidUntil: row.offer_valid_until instanceof Date ? row.offer_valid_until.toISOString().slice(0, 10) : null, sentAt: row.sent_at instanceof Date ? row.sent_at.toISOString() : null, respondedAt: row.responded_at instanceof Date ? row.responded_at.toISOString() : null, compensation: { annualCtc: Number(row.annual_ctc), currencyCode: String(row.currency_code) }, candidateJobApplicationId: String(row.candidate_job_application_id), jobRequirementId: String(row.job_requirement_id), department: row.department as string | null, workMode: row.work_mode as string | null, workLocation: row.work_location as string | null, probationMonths: row.probation_months as number | null, renderedSubject: row.rendered_subject as string | null, renderedBody: row.rendered_body as string | null, pdfFileAssetId: row.pdf_file_asset_id as string | null, offerLetterTemplateId: row.offer_letter_template_id as string | null, preparedBy: row.prepared_by as string | null, approvedBy: row.approved_by as string | null, approvedAt: row.approved_at instanceof Date ? row.approved_at.toISOString() : null, sentBy: row.sent_by as string | null, responseNote: row.response_note as string | null, withdrawalReason: row.withdrawal_reason as string | null, createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date().toISOString(), createdBy: row.created_by as string | null, updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : null, updatedBy: row.updated_by as string | null, version: Number(row.version) };
  }
}
