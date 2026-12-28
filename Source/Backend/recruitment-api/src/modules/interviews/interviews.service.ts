import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import {
  type CandidateInterviewSession,
  type CandidateQuestionView,
  type InterviewInvitationResult,
  type SubmitInterviewResult,
} from '@rms/shared';

import { AppConfigService } from '../../config';
import { TenantTransactionService, type TenantTx } from '../../common/database/tenant-transaction.service';
import { ConflictException, NotFoundException, ValidationException } from '../../common/errors';
import { DOMAIN_EVENTS } from '../../common/events/domain-events';
import { OutboxService } from '../../common/events/outbox.service';
import { RequestContextService, type InterviewPrincipal } from '../../common/tenant/request-context.service';
import { StoragePort } from '../../common/storage/storage.port';
import { NotificationQueueService } from '../notifications/notification-queue.service';
import { ResourcePolicyService } from '../authorization/resource-policy.service';
import type { CompleteVideoUploadDto, RequestVideoUploadDto, SaveAnswerDto } from './dto/interview.dto';

@Injectable()
export class InterviewsService {
  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly context: RequestContextService,
    private readonly config: AppConfigService,
    private readonly outbox: OutboxService,
    private readonly notifications: NotificationQueueService,
    private readonly policy: ResourcePolicyService,
    private readonly storage: StoragePort
  ) {}

  async list() {
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`
        SELECT i.id, i.interview_status, i.interview_type, i.scheduled_start_at, i.scheduled_end_at,
            i.interview_reference_number, i.invited_at, c.first_name, c.last_name, j.job_title,
            e.recommendation, e.overall_rating
          FROM rms.interviews i
          JOIN rms.candidates c ON c.id = i.candidate_id
          JOIN rms.job_requirements j ON j.id = i.job_requirement_id
          LEFT JOIN LATERAL (
            SELECT e.recommendation, e.overall_rating
              FROM rms.candidate_evaluations e
             WHERE e.interview_id = i.id
               AND e.tenant_id = i.tenant_id
               AND e.evaluation_status <> 'WITHDRAWN'
             ORDER BY e.submitted_at DESC NULLS LAST, e.created_at DESC
             LIMIT 1
          ) e ON TRUE
         WHERE i.is_deleted = FALSE
         ORDER BY COALESCE(i.scheduled_start_at, i.invited_at, i.created_at) DESC
         LIMIT 100
      `;
      return rows.map((row) => ({
        id: String(row.id),
        candidateName: `${String(row.first_name)} ${String(row.last_name ?? '')}`.trim(),
        jobTitle: String(row.job_title),
        interviewReferenceNumber: String(row.interview_reference_number),
        interviewStatus: String(row.interview_status),
        interviewType: String(row.interview_type),
        scheduledStartAt: row.scheduled_start_at instanceof Date ? row.scheduled_start_at.toISOString() : null,
        scheduledEndAt: row.scheduled_end_at instanceof Date ? row.scheduled_end_at.toISOString() : null,
        invitedAt: row.invited_at instanceof Date ? row.invited_at.toISOString() : null,
        evaluation: row.recommendation == null && row.overall_rating == null ? null : {
          recommendation: String(row.recommendation ?? ''),
          overallRating: row.overall_rating == null ? null : Number(row.overall_rating),
        },
      }));
    });
  }

  async invite(applicationId: string, versionId: string): Promise<InterviewInvitationResult> {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();
    const rawToken = randomBytes(this.config.interview.tokenBytes).toString('base64url');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + this.config.interview.tokenTtlHours * 60 * 60 * 1000);

    const interviewId = await this.transactions.run(async (tx) => {
      await this.policy.assertApplicationAccess(tx, applicationId);
      const source = await tx.$queryRaw<Array<{ candidate_id: string; job_requirement_id: string; email: string; first_name: string; job_title: string; attempt_number: number }>>`
        SELECT a.candidate_id, a.job_requirement_id, c.email, c.first_name, j.job_title, a.attempt_number
          FROM rms.candidate_job_applications a
          JOIN rms.candidates c ON c.id = a.candidate_id AND c.is_deleted = FALSE
          JOIN rms.job_requirements j ON j.id = a.job_requirement_id AND j.is_deleted = FALSE
         WHERE a.id = ${applicationId}::uuid AND a.is_deleted = FALSE
      `;
      const set = await tx.$queryRaw<Array<{ total_score: unknown; time_limit_minutes: number | null; allow_resume: boolean; navigation_mode: string; question_set_id: string }>>`
        SELECT v.total_score, v.time_limit_minutes, v.allow_resume, v.navigation_mode, v.question_set_id
          FROM rms.question_set_versions v WHERE v.id = ${versionId}::uuid AND v.status = 'PUBLISHED' AND v.is_deleted = FALSE
      `;
      if (!source[0]) throw new NotFoundException('Application');
      if (!set[0]) throw new ConflictException('Only a published question-set version can be invited.');
      const id = cryptoRandomUuid();
      const tokenId = cryptoRandomUuid();
      await tx.$executeRaw`
        INSERT INTO rms.interviews
          (id, tenant_id, candidate_job_application_id, candidate_id, job_requirement_id, question_set_version_id,
           interview_reference_number, interview_round, interview_type, interview_status, expires_at, time_limit_minutes,
           allow_resume, navigation_mode, total_possible_score, invited_at, invited_by, created_by)
        VALUES (${id}::uuid, ${tenantId}::uuid, ${applicationId}::uuid, ${source[0].candidate_id}::uuid,
          ${source[0].job_requirement_id}::uuid, ${versionId}::uuid, app.next_reference_number('INT', ${tenantId}::uuid),
          (SELECT COALESCE(MAX(interview_round), 0) + 1 FROM rms.interviews WHERE tenant_id = ${tenantId}::uuid AND candidate_job_application_id = ${applicationId}::uuid),
          'ONLINE_ASSESSMENT', 'INVITED', ${expiresAt}, ${set[0].time_limit_minutes}, ${set[0].allow_resume},
          ${set[0].navigation_mode}, ${set[0].total_score}, now(), ${actorId}::uuid, ${actorId}::uuid)
      `;
      const questions = await tx.$queryRaw<Array<Record<string, unknown>> >`
        SELECT x.*, q.question_code, q.question_text, q.question_html, q.question_type, q.rating_type,
               q.difficulty_level, q.timer_seconds, q.max_video_seconds, q.max_answer_characters,
               q.auto_scored, q.model_answer, q.reviewer_explanation, q.question_version,
               q.tags,
               ARRAY(SELECT o.option_label FROM rms.question_correct_options c JOIN rms.question_options o ON o.id = c.question_option_id
                      WHERE c.question_id = q.id ORDER BY o.display_order) AS correct_option_labels,
               COALESCE((SELECT jsonb_agg(jsonb_build_object('label', o.option_label, 'text', o.option_text, 'displayOrder', o.display_order) ORDER BY o.display_order)
                           FROM rms.question_options o WHERE o.question_id = q.id AND o.is_deleted = FALSE AND o.is_active = TRUE), '[]'::jsonb) AS options_snapshot
          FROM rms.question_set_questions x JOIN rms.question_bank q ON q.id = x.question_id
         WHERE x.question_set_version_id = ${versionId}::uuid AND x.is_deleted = FALSE ORDER BY x.display_order
      `;
      for (const question of questions) {
        await tx.$executeRaw`
          INSERT INTO rms.interview_questions
            (tenant_id, interview_id, source_question_id, source_question_version, display_order,
             question_text_snapshot, question_html_snapshot, question_type, rating_type, difficulty_level,
             points, timer_seconds, max_video_seconds, max_answer_characters, auto_scored,
             correct_option_labels, model_answer_snapshot, reviewer_explanation_snapshot, options_snapshot, created_by)
          VALUES (${tenantId}::uuid, ${id}::uuid, ${question.question_id}::uuid, ${question.question_version}::int,
             ${question.display_order}::int, ${question.question_text}, ${question.question_html}, ${question.question_type},
             ${question.rating_type}, ${question.difficulty_level}, ${question.points},
             COALESCE(${question.timer_seconds_override}::int, ${question.timer_seconds}::int),
             ${question.max_video_seconds}, ${question.max_answer_characters}, ${question.auto_scored},
             ${question.correct_option_labels}::text[], ${question.model_answer}, ${question.reviewer_explanation},
             ${JSON.stringify(question.options_snapshot ?? [])}::jsonb, ${actorId}::uuid)
        `;
      }
      await tx.$executeRaw`
        INSERT INTO rms.interview_access_tokens
          (id, tenant_id, interview_id, token_hash, token_lookup_prefix, issued_by, expires_at, created_by)
        VALUES (${tokenId}::uuid, ${tenantId}::uuid, ${id}::uuid, ${tokenHash}, ${tokenHash.slice(0, 8)}, ${actorId}::uuid, ${expiresAt}, ${actorId}::uuid)
      `;
      await this.notifications.queue(tx, {
        templateCode: 'CANDIDATE_INTERVIEW_INVITATION',
        recipientCandidateId: source[0].candidate_id,
        recipientAddress: source[0].email,
        recipientDisplayName: source[0].first_name,
        templateData: {
          candidateFirstName: source[0].first_name,
          jobTitle: source[0].job_title,
          interviewUrl: `${this.config.interview.linkBaseUrl}?token=${rawToken}`,
          expiresAt: expiresAt.toISOString(),
        },
        relatedEntityType: 'interview', relatedEntityId: id,
      });
      await this.outbox.publish(tx, { eventType: DOMAIN_EVENTS.INTERVIEW_INVITED, aggregateType: 'interview', aggregateId: id, payload: { interviewId: id, candidateId: source[0].candidate_id, candidateJobApplicationId: applicationId, jobRequirementId: source[0].job_requirement_id, expiresAt: expiresAt.toISOString(), includesVideoQuestions: questions.some((question) => question.question_type === 'VIDEO_RECORDING') } });
      return id;
    });
    const row = await this.transactions.run((tx) => tx.$queryRaw<Array<{ interview_reference_number: string }>>`SELECT interview_reference_number FROM rms.interviews WHERE id = ${interviewId}::uuid`);
    return { interviewId, interviewReferenceNumber: row[0].interview_reference_number, expiresAt: expiresAt.toISOString(), sentTo: 'candidate', interviewUrl: `${this.config.interview.linkBaseUrl}?token=${rawToken}` };
  }

  async open(principal: InterviewPrincipal): Promise<{ session: CandidateInterviewSession; questions: CandidateQuestionView[] }> {
    const result = await this.transactions.run(async (tx) => {
      const interview = await this.loadInterview(tx, principal.interviewId);
      let sessionId = principal.sessionId;
      if (!sessionId) {
        const id = cryptoRandomUuid();
        const deadline = interview.time_limit_minutes ? new Date(Date.now() + Number(interview.time_limit_minutes) * 60 * 1000) : null;
        await tx.$executeRaw`
          INSERT INTO rms.interview_sessions (id, tenant_id, interview_id, interview_access_token_id, server_deadline_at, created_by)
          VALUES (${id}::uuid, ${principal.tenantId}::uuid, ${principal.interviewId}::uuid, ${principal.interviewAccessTokenId}::uuid, ${deadline}, NULL)
          ON CONFLICT DO NOTHING
        `;
        const activeSession = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id
            FROM rms.interview_sessions
           WHERE tenant_id = ${principal.tenantId}::uuid
             AND interview_id = ${principal.interviewId}::uuid
             AND session_status = 'ACTIVE'
           ORDER BY started_at DESC
           LIMIT 1
        `;
        sessionId = activeSession[0]?.id ?? id;
        await tx.$executeRaw`UPDATE rms.interviews SET interview_status = 'IN_PROGRESS', started_at = COALESCE(started_at, now()) WHERE id = ${principal.interviewId}::uuid AND interview_status = 'INVITED'`;
      }
      const questions = await tx.$queryRaw<Array<Record<string, unknown>> >`SELECT * FROM rms.interview_questions WHERE interview_id = ${principal.interviewId}::uuid ORDER BY display_order`;
      const answers = await tx.$queryRaw<Array<Record<string, unknown>> >`SELECT * FROM rms.interview_answers WHERE interview_id = ${principal.interviewId}::uuid`;
      const selections = await tx.$queryRaw<Array<{ interview_answer_id: string; selected_option_label: string }>>`SELECT interview_answer_id, selected_option_label FROM rms.interview_answer_options WHERE interview_answer_id IN (SELECT id FROM rms.interview_answers WHERE interview_id = ${principal.interviewId}::uuid)`;
      const answerMap = new Map(answers.map((answer) => [String(answer.interview_question_id), answer]));
      const selectionMap = new Map<string, string[]>();
      for (const selection of selections) selectionMap.set(selection.interview_answer_id, [...(selectionMap.get(selection.interview_answer_id) ?? []), selection.selected_option_label]);
      const mapped = questions.map((question) => this.toCandidateQuestion(question, answerMap.get(String(question.id)), selectionMap));
      return { interview, sessionId, questions: mapped };
    });
    return { session: this.toSession(result.interview, result.questions), questions: result.questions };
  }

  async saveAnswer(principal: InterviewPrincipal, questionId: string, dto: SaveAnswerDto): Promise<void> {
    await this.transactions.run(async (tx) => {
      const question = await tx.$queryRaw<Array<Record<string, unknown>> >`SELECT * FROM rms.interview_questions WHERE id = ${questionId}::uuid AND interview_id = ${principal.interviewId}::uuid`;
      if (!question[0]) throw new NotFoundException('Interview question');
      if (dto.descriptiveAnswer && Number(question[0].max_answer_characters ?? 0) > 0 && dto.descriptiveAnswer.length > Number(question[0].max_answer_characters)) throw new ValidationException([{ field: 'descriptiveAnswer', message: 'Answer exceeds the question limit.' }]);
      const allowed = ((question[0].options_snapshot ?? []) as Array<{ label: string }>).map((option) => option.label);
      if (dto.selectedOptionLabels?.some((label) => !allowed.includes(label))) throw new ValidationException([{ field: 'selectedOptionLabels', message: 'One or more selected options are invalid.' }]);
      const answer = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM rms.interview_answers WHERE interview_question_id = ${questionId}::uuid`;
      const answerId = answer[0]?.id ?? cryptoRandomUuid();
      await tx.$executeRaw`
        INSERT INTO rms.interview_answers (id, tenant_id, interview_id, interview_question_id, interview_session_id, answer_status, descriptive_answer, answer_character_count, is_auto_saved, auto_saved_at, time_spent_seconds, timer_expired, created_by)
        VALUES (${answerId}::uuid, ${principal.tenantId}::uuid, ${principal.interviewId}::uuid, ${questionId}::uuid, ${principal.sessionId}::uuid, ${dto.descriptiveAnswer || (dto.selectedOptionLabels?.length ?? 0) ? 'ANSWERED' : 'DRAFT'}, ${dto.descriptiveAnswer ?? null}, ${dto.descriptiveAnswer?.length ?? 0}, TRUE, now(), ${dto.timeSpentSeconds ?? 0}, ${dto.timerExpired ?? false}, NULL)
        ON CONFLICT (tenant_id, interview_question_id) DO UPDATE SET descriptive_answer = EXCLUDED.descriptive_answer, answer_character_count = EXCLUDED.answer_character_count, answer_status = EXCLUDED.answer_status, is_auto_saved = TRUE, auto_saved_at = now(), time_spent_seconds = EXCLUDED.time_spent_seconds, timer_expired = EXCLUDED.timer_expired, interview_session_id = EXCLUDED.interview_session_id
      `;
      await tx.$executeRaw`DELETE FROM rms.interview_answer_options WHERE interview_answer_id = ${answerId}::uuid`;
      for (const label of dto.selectedOptionLabels ?? []) await tx.$executeRaw`INSERT INTO rms.interview_answer_options (tenant_id, interview_answer_id, selected_option_label) VALUES (${principal.tenantId}::uuid, ${answerId}::uuid, ${label})`;
    });
  }

  async requestVideoUpload(principal: InterviewPrincipal, questionId: string, dto: RequestVideoUploadDto) {
    if (dto.sizeBytes > this.config.storage.maxVideoBytes) throw new ValidationException([{ field: 'sizeBytes', message: 'The video exceeds the configured size limit.' }]);
    return this.transactions.run(async (tx) => {
      const question = await tx.$queryRaw<Array<{ id: string; question_type: string }>>`SELECT id, question_type FROM rms.interview_questions WHERE id = ${questionId}::uuid AND interview_id = ${principal.interviewId}::uuid`;
      if (!question[0] || question[0].question_type !== 'VIDEO_RECORDING') throw new NotFoundException('Video interview question');
      const existing = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM rms.interview_answers WHERE interview_question_id = ${questionId}::uuid`;
      const answerId = existing[0]?.id ?? randomUUID();
      if (!existing[0]) await tx.$executeRaw`INSERT INTO rms.interview_answers (id, tenant_id, interview_id, interview_question_id, interview_session_id, answer_status, descriptive_answer, is_auto_saved, auto_saved_at) VALUES (${answerId}::uuid, ${principal.tenantId}::uuid, ${principal.interviewId}::uuid, ${questionId}::uuid, ${principal.sessionId}::uuid, 'DRAFT', NULL, TRUE, now())`;
      const fileAssetId = randomUUID();
      const objectKey = `tenants/${principal.tenantId}/interviews/${principal.interviewId}/${fileAssetId}/answer.${dto.contentType === 'video/mp4' ? 'mp4' : 'webm'}`;
      const upload = await this.storage.presignUpload({ bucket: this.config.storage.privateBucket, objectKey, contentType: dto.contentType, contentLength: dto.sizeBytes, ttlSeconds: this.config.storage.uploadTtlSec, kmsKeyId: this.config.storage.kmsKeyId });
      await tx.$executeRaw`INSERT INTO rms.file_assets (id, tenant_id, asset_category, owner_entity_type, owner_entity_id, bucket_name, object_key, original_file_name, content_type, size_bytes, upload_status, scan_status) VALUES (${fileAssetId}::uuid, ${principal.tenantId}::uuid, 'VIDEO_ANSWER', 'INTERVIEW_ANSWER', ${answerId}::uuid, ${this.config.storage.privateBucket}, ${objectKey}, ${dto.originalFileName}, ${dto.contentType}, ${dto.sizeBytes}, 'PENDING', 'NOT_SCANNED')`;
      return { fileAssetId, uploadUrl: upload.uploadUrl, method: upload.method, headers: upload.headers, fields: upload.fields, expiresAt: upload.expiresAt.toISOString() };
    });
  }

  async completeVideoUpload(principal: InterviewPrincipal, questionId: string, fileAssetId: string, dto: CompleteVideoUploadDto) {
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ answer_id: string; bucket_name: string; object_key: string; content_type: string }>>`SELECT a.id AS answer_id, f.bucket_name, f.object_key, f.content_type FROM rms.interview_answers a JOIN rms.file_assets f ON f.owner_entity_id = a.id AND f.id = ${fileAssetId}::uuid WHERE a.interview_id = ${principal.interviewId}::uuid AND a.interview_question_id = ${questionId}::uuid AND f.tenant_id = ${principal.tenantId}::uuid AND f.is_deleted = FALSE`;
      if (!rows[0]) throw new NotFoundException('Video upload');
      const metadata = await this.storage.head(rows[0].bucket_name, rows[0].object_key);
      if (!metadata) throw new ValidationException([{ field: 'file', message: 'The uploaded video is not available yet.' }]);
      const videoId = randomUUID();
      await tx.$executeRaw`UPDATE rms.file_assets SET upload_status = 'CONFIRMED', upload_completed_at = now(), size_bytes = ${metadata.sizeBytes}, checksum_sha256 = ${metadata.checksumSha256}, scan_status = 'SKIPPED', scanned_at = now() WHERE id = ${fileAssetId}::uuid`;
      await tx.$executeRaw`UPDATE rms.interview_video_responses SET is_current = FALSE, updated_at = now() WHERE interview_answer_id = ${rows[0].answer_id}::uuid AND is_current = TRUE`;
      await tx.$executeRaw`INSERT INTO rms.interview_video_responses (id, tenant_id, interview_answer_id, file_asset_id, duration_seconds, recorded_at, upload_completed_at, processing_status, is_current) VALUES (${videoId}::uuid, ${principal.tenantId}::uuid, ${rows[0].answer_id}::uuid, ${fileAssetId}::uuid, ${dto.durationSeconds ?? null}, now(), now(), 'READY', TRUE)`;
      await tx.$executeRaw`UPDATE rms.interview_answers SET answer_status = 'ANSWERED', descriptive_answer = 'Video response recorded', is_auto_saved = TRUE, auto_saved_at = now() WHERE id = ${rows[0].answer_id}::uuid`;
      return { fileAssetId, videoResponseId: videoId };
    });
  }

  async submit(principal: InterviewPrincipal): Promise<SubmitInterviewResult> {
    return this.transactions.run(async (tx) => {
      const interview = await this.loadInterview(tx, principal.interviewId);
      if (['SUBMITTED', 'EVALUATED'].includes(String(interview.interview_status))) throw new ConflictException('This interview has already been submitted.');
      await tx.$executeRaw`UPDATE rms.interview_answers SET answer_status = CASE WHEN answer_status IN ('DRAFT', 'ANSWERED') THEN 'ANSWERED' ELSE answer_status END, submitted_at = now() WHERE interview_id = ${principal.interviewId}::uuid`;
      await tx.$executeRaw`UPDATE rms.interview_sessions SET session_status = 'COMPLETED', ended_at = now(), end_reason = 'SUBMITTED' WHERE id = ${principal.sessionId}::uuid`;
      await tx.$executeRaw`UPDATE rms.interviews SET interview_status = 'SUBMITTED', submitted_at = now() WHERE id = ${principal.interviewId}::uuid`;
      const count = await tx.$queryRaw<Array<{ answered: string; total: string }>>`SELECT (SELECT count(*) FROM rms.interview_answers WHERE interview_id = ${principal.interviewId}::uuid AND answer_status = 'ANSWERED')::text AS answered, (SELECT count(*) FROM rms.interview_questions WHERE interview_id = ${principal.interviewId}::uuid)::text AS total`;
      const submittedAt = new Date().toISOString();
      await this.outbox.publish(tx, { eventType: DOMAIN_EVENTS.INTERVIEW_SUBMITTED, aggregateType: 'interview', aggregateId: principal.interviewId, payload: { interviewId: principal.interviewId, candidateJobApplicationId: principal.candidateJobApplicationId, submittedAt, answeredQuestions: Number(count[0]?.answered ?? 0), totalQuestions: Number(count[0]?.total ?? 0) } });
      return { interviewId: principal.interviewId, interviewReferenceNumber: String(interview.interview_reference_number), submittedAt, answeredQuestions: Number(count[0]?.answered ?? 0), totalQuestions: Number(count[0]?.total ?? 0) };
    });
  }

  private async loadInterview(tx: TenantTx, id: string) {
    const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`SELECT i.*, c.first_name AS candidate_first_name, c.email, j.job_title, s.display_name AS company_name, v.instructions FROM rms.interviews i JOIN rms.candidates c ON c.id = i.candidate_id JOIN rms.job_requirements j ON j.id = i.job_requirement_id JOIN rms.tenants s ON s.id = i.tenant_id JOIN rms.question_set_versions v ON v.id = i.question_set_version_id WHERE i.id = ${id}::uuid AND i.is_deleted = FALSE`;
    if (!rows[0]) throw new NotFoundException('Interview');
    return rows[0];
  }

  private toCandidateQuestion(question: Record<string, unknown>, answer: Record<string, unknown> | undefined, selections: Map<string, string[]>): CandidateQuestionView {
    const options = (question.options_snapshot ?? []) as Array<{ label: string; text: string; displayOrder: number }>;
    return { id: String(question.id), displayOrder: Number(question.display_order), questionText: String(question.question_text_snapshot), questionHtml: question.question_html_snapshot as string | null, questionType: question.question_type as CandidateQuestionView['questionType'], points: Number(question.points), timerSeconds: question.timer_seconds as number | null, maxVideoSeconds: question.max_video_seconds as number | null, maxAnswerCharacters: question.max_answer_characters as number | null, isMandatory: true, sectionName: null, options, answer: { status: (answer?.answer_status ?? 'NOT_ANSWERED') as CandidateQuestionView['answer']['status'], descriptiveAnswer: answer?.descriptive_answer as string | null ?? null, selectedOptionLabels: answer ? selections.get(String(answer.id)) ?? [] : [], hasVideo: false, timeSpentSeconds: Number(answer?.time_spent_seconds ?? 0), autoSavedAt: answer?.auto_saved_at instanceof Date ? answer.auto_saved_at.toISOString() : null } };
  }

  private toSession(interview: Record<string, unknown>, questions: CandidateQuestionView[]): CandidateInterviewSession {
    return { interviewId: String(interview.id), interviewReferenceNumber: String(interview.interview_reference_number), companyName: String(interview.company_name), companyLogoUrl: null, jobTitle: String(interview.job_title), candidateFirstName: String(interview.candidate_first_name), status: interview.interview_status as CandidateInterviewSession['status'], navigationMode: interview.navigation_mode as CandidateInterviewSession['navigationMode'], allowResume: Boolean(interview.allow_resume), instructions: interview.instructions as string | null, totalQuestions: questions.length, answeredQuestions: questions.filter((question) => question.answer.status === 'ANSWERED').length, timeLimitMinutes: interview.time_limit_minutes as number | null, serverDeadlineAt: null, serverTimeAt: new Date().toISOString(), autoSaveIntervalSeconds: 30, requiresConsent: true, currentQuestionIndex: 0 };
  }
}

function cryptoRandomUuid(): string {
  return randomUUID();
}
