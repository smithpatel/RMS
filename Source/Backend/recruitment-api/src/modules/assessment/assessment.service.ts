import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import {
  type EvaluationDetail,
  type HiringDecisionEntry,
  type QuestionDetail,
  type QuestionSetSummary,
  type QuestionSetVersionSummary,
  type QuestionSetVersionDetail,
  type QuestionSummary,
} from '@rms/shared';

import { TenantTransactionService, type TenantTx } from '../../common/database/tenant-transaction.service';
import { ConflictException, NotFoundException, ValidationException } from '../../common/errors';
import { RequestContextService } from '../../common/tenant/request-context.service';
import { paginate, resolveSort, type PageQueryDto } from '../../common/validation';
import { AuditService } from '../audit/audit.service';
import type {
  AddVersionQuestionDto,
  CreateQuestionDto,
  CreateQuestionSetDto,
  CreateVersionDto,
  CreateEvaluationDto,
  CreateHiringDecisionDto,
  QuestionListQueryDto,
  QuestionSetListQueryDto,
  UpdateQuestionDto,
  UpdateQuestionSetDto,
  UpdateVersionDto,
  UpdateVersionQuestionDto,
  QuestionEvaluationDto,
} from './dto/assessment.dto';

const QUESTION_SORTABLE: Readonly<Record<string, string>> = {
  questionCode: 'q.question_code',
  questionType: 'q.question_type',
  difficultyLevel: 'q.difficulty_level',
  createdAt: 'q.created_at',
};
const SET_SORTABLE: Readonly<Record<string, string>> = {
  name: 's.name',
  setCode: 's.set_code',
  status: 's.status',
  createdAt: 's.created_at',
};

interface QuestionRow {
  id: string;
  question_code: string;
  question_text: string;
  question_html: string | null;
  question_type: string;
  technology: string | null;
  technology_entry_id: string | null;
  category: string | null;
  difficulty_level: string;
  rating_type: string;
  max_score: unknown;
  timer_seconds: number | null;
  max_video_seconds: number | null;
  max_answer_characters: number | null;
  auto_scored: boolean;
  is_active: boolean;
  question_version: number;
  tags: string[];
  reviewer_explanation: string | null;
  model_answer: string | null;
  used_in_set_count: string;
  created_at: Date;
  created_by: string | null;
  updated_at: Date | null;
  updated_by: string | null;
  version: number;
}

@Injectable()
export class AssessmentService {
  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly context: RequestContextService,
    private readonly audit: AuditService
  ) {}

  async getReview(interviewId: string) {
    const tenantId = this.context.requireTenantId();
    return this.transactions.run(async (tx) => {
      const interview = await tx.$queryRaw<Array<{ id: string; candidate_name: string; job_title: string; interview_status: string }>>`
        SELECT i.id, concat_ws(' ', c.first_name, c.last_name) AS candidate_name, j.job_title, i.interview_status
          FROM rms.interviews i
          JOIN rms.candidates c ON c.id = i.candidate_id
          JOIN rms.job_requirements j ON j.id = i.job_requirement_id
         WHERE i.tenant_id = ${tenantId}::uuid AND i.id = ${interviewId}::uuid AND i.is_deleted = FALSE
      `;
      if (!interview[0]) throw new NotFoundException('Interview');
      if (!['SUBMITTED', 'EVALUATED'].includes(interview[0].interview_status)) throw new ConflictException('Only submitted interviews can be reviewed.');
      const questions = await tx.$queryRaw<Array<Record<string, unknown>> >`
        SELECT q.id AS question_id, q.display_order, q.question_text_snapshot, q.question_type,
               q.options_snapshot, a.id AS answer_id, a.answer_status, a.descriptive_answer,
              a.time_spent_seconds, v.file_asset_id AS video_file_asset_id,
              v.duration_seconds AS video_duration_seconds, v.processing_status AS video_processing_status,
              v.transcript_text AS video_transcript_text,
               COALESCE((SELECT array_agg(o.selected_option_label ORDER BY o.selected_option_label)
                           FROM rms.interview_answer_options o WHERE o.interview_answer_id = a.id), ARRAY[]::text[]) AS selected_options
          FROM rms.interview_questions q
          LEFT JOIN rms.interview_answers a ON a.interview_question_id = q.id
            LEFT JOIN rms.interview_video_responses v ON v.interview_answer_id = a.id AND v.is_current = TRUE
         WHERE q.tenant_id = ${tenantId}::uuid AND q.interview_id = ${interviewId}::uuid
         ORDER BY q.display_order
      `;
      const evaluation = this.context.userId
        ? await tx.$queryRaw<Array<Record<string, unknown>> >`
            SELECT e.id, e.technical_rating, e.communication_rating, e.problem_solving_rating,
                   e.cultural_fit_rating, e.overall_rating, e.recommendation,
                   e.recommend_further_interview, e.strengths, e.weaknesses, e.final_comments,
                   qe.interview_answer_id, qe.rating_type, qe.is_correct, qe.rating_value, qe.comments
              FROM rms.candidate_evaluations e
              LEFT JOIN rms.question_evaluations qe ON qe.candidate_evaluation_id = e.id
             WHERE e.tenant_id = ${tenantId}::uuid
               AND e.interview_id = ${interviewId}::uuid
               AND e.evaluator_user_id = ${this.context.userId}::uuid
             ORDER BY qe.created_at
          `
        : [];
      const savedEvaluation = evaluation[0]
        ? {
            id: String(evaluation[0].id),
            technicalRating: evaluation[0].technical_rating == null ? null : Number(evaluation[0].technical_rating),
            communicationRating: evaluation[0].communication_rating == null ? null : Number(evaluation[0].communication_rating),
            problemSolvingRating: evaluation[0].problem_solving_rating == null ? null : Number(evaluation[0].problem_solving_rating),
            culturalFitRating: evaluation[0].cultural_fit_rating == null ? null : Number(evaluation[0].cultural_fit_rating),
            overallRating: evaluation[0].overall_rating == null ? null : Number(evaluation[0].overall_rating),
            recommendation: evaluation[0].recommendation as string | null,
            recommendFurtherInterview: Boolean(evaluation[0].recommend_further_interview),
            strengths: evaluation[0].strengths as string | null,
            weaknesses: evaluation[0].weaknesses as string | null,
            finalComments: evaluation[0].final_comments as string | null,
            questionEvaluations: evaluation.filter((item) => item.interview_answer_id).map((item) => ({
              interviewAnswerId: String(item.interview_answer_id),
              ratingType: String(item.rating_type),
              isCorrect: item.is_correct as boolean | null,
              ratingValue: item.rating_value == null ? null : Number(item.rating_value),
              comments: item.comments as string | null,
            })),
          }
        : null;
      return {
        interviewId: String(interview[0].id),
        candidateName: String(interview[0].candidate_name),
        jobTitle: String(interview[0].job_title),
        interviewStatus: String(interview[0].interview_status),
        evaluation: savedEvaluation,
        questions: questions.map((question) => ({
          id: String(question.question_id),
          displayOrder: Number(question.display_order),
          prompt: String(question.question_text_snapshot),
          type: String(question.question_type),
          options: question.options_snapshot ?? [],
          answerId: question.answer_id ? String(question.answer_id) : null,
          answerStatus: String(question.answer_status ?? 'NOT_ANSWERED'),
          answer: question.descriptive_answer as string | null,
          selectedOptions: (question.selected_options as string[] | null) ?? [],
          timeSpentSeconds: Number(question.time_spent_seconds ?? 0),
          videoResponse: question.video_file_asset_id ? {
            fileAssetId: String(question.video_file_asset_id),
            durationSeconds: question.video_duration_seconds == null ? null : Number(question.video_duration_seconds),
            processingStatus: String(question.video_processing_status ?? 'PENDING'),
            transcript: question.video_transcript_text as string | null,
          } : null,
        })),
      };
    });
  }

  async submitEvaluation(interviewId: string, dto: CreateEvaluationDto): Promise<EvaluationDetail> {
    const tenantId = this.context.requireTenantId();
    const evaluatorId = this.context.userId;
    if (!evaluatorId) throw new ValidationException([{ field: 'evaluator', message: 'An authenticated evaluator is required.' }]);

    return this.transactions.run(async (tx) => {
      const interview = await tx.$queryRaw<Array<{ id: string; candidate_job_application_id: string; interview_status: string }>>`
        SELECT id, candidate_job_application_id, interview_status
          FROM rms.interviews
         WHERE tenant_id = ${tenantId}::uuid AND id = ${interviewId}::uuid AND is_deleted = FALSE
      `;
      if (!interview[0]) throw new NotFoundException('Interview');
      if (!['SUBMITTED', 'EVALUATED'].includes(interview[0].interview_status)) {
        throw new ConflictException('An evaluation can only be submitted after the interview is submitted.');
      }
      const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM rms.candidate_evaluations
         WHERE tenant_id = ${tenantId}::uuid AND interview_id = ${interviewId}::uuid
           AND evaluator_user_id = ${evaluatorId}::uuid AND evaluation_status <> 'WITHDRAWN'
      `;
      const evaluationId = duplicate[0]?.id ?? randomUUID();
      const manualScore = (dto.questionEvaluations ?? []).reduce((total, item) => total + (item.awardedScore ?? 0), 0);
      if (duplicate[0]) {
        await tx.$executeRaw`
          UPDATE rms.candidate_evaluations
             SET evaluation_status = 'SUBMITTED', technical_rating = ${dto.technicalRating},
                 communication_rating = ${dto.communicationRating}, problem_solving_rating = ${dto.problemSolvingRating},
                 cultural_fit_rating = ${dto.culturalFitRating}, overall_rating = ${dto.overallRating},
                 recommendation = ${dto.recommendation}, recommend_further_interview = ${dto.recommendFurtherInterview ?? false},
                 strengths = ${dto.strengths ?? null}, weaknesses = ${dto.weaknesses ?? null},
                 final_comments = ${dto.finalComments ?? null}, manual_score_total = ${manualScore},
                 submitted_at = now(), updated_at = now(), updated_by = ${evaluatorId}::uuid, version = version + 1
           WHERE id = ${evaluationId}::uuid AND tenant_id = ${tenantId}::uuid
        `;
        await tx.$executeRaw`DELETE FROM rms.question_evaluations WHERE candidate_evaluation_id = ${evaluationId}::uuid`;
      } else {
        await tx.$executeRaw`
          INSERT INTO rms.candidate_evaluations
            (id, tenant_id, interview_id, candidate_job_application_id, evaluator_user_id,
             evaluation_status, technical_rating, communication_rating, problem_solving_rating,
             cultural_fit_rating, overall_rating, recommendation, recommend_further_interview,
             strengths, weaknesses, final_comments, manual_score_total, created_by)
          VALUES (${evaluationId}::uuid, ${tenantId}::uuid, ${interviewId}::uuid,
            ${interview[0].candidate_job_application_id}::uuid, ${evaluatorId}::uuid, 'SUBMITTED',
            ${dto.technicalRating}, ${dto.communicationRating}, ${dto.problemSolvingRating},
            ${dto.culturalFitRating}, ${dto.overallRating}, ${dto.recommendation},
            ${dto.recommendFurtherInterview ?? false}, ${dto.strengths ?? null}, ${dto.weaknesses ?? null},
            ${dto.finalComments ?? null}, ${manualScore}, ${evaluatorId}::uuid)
        `;
      }
      for (const item of dto.questionEvaluations ?? []) await this.insertQuestionEvaluation(tx, tenantId, evaluationId, interviewId, item, evaluatorId);
      await tx.$executeRaw`
        UPDATE rms.interviews SET interview_status = 'EVALUATED'
         WHERE id = ${interviewId}::uuid AND interview_status = 'SUBMITTED'
      `;
      await this.audit.record(tx, { action: 'interview.evaluated', entityType: 'candidate_evaluation', entityId: evaluationId, entityLabel: interviewId });
      return this.loadEvaluation(tx, evaluationId);
    });
  }

  async createHiringDecision(interviewId: string, dto: CreateHiringDecisionDto): Promise<HiringDecisionEntry> {
    const tenantId = this.context.requireTenantId();
    const actorId = this.context.userId;
    if (!actorId) throw new ValidationException([{ field: 'decidedBy', message: 'An authenticated user is required.' }]);
    return this.transactions.run(async (tx) => {
      const interview = await tx.$queryRaw<Array<{ candidate_job_application_id: string }>>`
        SELECT candidate_job_application_id FROM rms.interviews
         WHERE tenant_id = ${tenantId}::uuid AND id = ${interviewId}::uuid AND is_deleted = FALSE
      `;
      if (!interview[0]) throw new NotFoundException('Interview');
      const previous = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM rms.hiring_decisions
         WHERE tenant_id = ${tenantId}::uuid AND candidate_job_application_id = ${interview[0].candidate_job_application_id}::uuid
           AND decision_stage = ${dto.decisionStage} AND is_current = TRUE AND is_deleted = FALSE
         ORDER BY decided_at DESC LIMIT 1
      `;
      await tx.$executeRaw`
        UPDATE rms.hiring_decisions SET is_current = FALSE, updated_by = ${actorId}::uuid
         WHERE tenant_id = ${tenantId}::uuid AND candidate_job_application_id = ${interview[0].candidate_job_application_id}::uuid
           AND decision_stage = ${dto.decisionStage} AND is_current = TRUE
      `;
      const id = randomUUID();
      await tx.$executeRaw`
        INSERT INTO rms.hiring_decisions
          (id, tenant_id, candidate_job_application_id, interview_id, decision, decision_stage,
           decided_by, decided_at, decision_comment, supersedes_decision_id, is_current, created_by)
        VALUES (${id}::uuid, ${tenantId}::uuid, ${interview[0].candidate_job_application_id}::uuid,
          ${interviewId}::uuid, ${dto.decision}, ${dto.decisionStage}, ${actorId}::uuid, now(),
          ${dto.decisionComment ?? null}, ${previous[0]?.id ?? null}::uuid, TRUE, ${actorId}::uuid)
      `;
      await this.audit.record(tx, { action: 'hiring_decision.created', entityType: 'hiring_decision', entityId: id, entityLabel: dto.decision });
      const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`
        SELECT d.*, u.first_name, u.last_name FROM rms.hiring_decisions d JOIN rms.users u ON u.id = d.decided_by
         WHERE d.id = ${id}::uuid
      `;
      const row = rows[0];
      return { id, decision: row.decision as HiringDecisionEntry['decision'], decisionStage: row.decision_stage as HiringDecisionEntry['decisionStage'], decidedBy: String(row.decided_by), decidedByName: `${String(row.first_name)} ${String(row.last_name)}`.trim(), decidedAt: row.decided_at instanceof Date ? row.decided_at.toISOString() : new Date().toISOString(), decisionComment: String(row.decision_comment ?? ''), supersedesDecisionId: row.supersedes_decision_id as string | null, isCurrent: Boolean(row.is_current) };
    });
  }

  private async insertQuestionEvaluation(tx: TenantTx, tenantId: string, evaluationId: string, interviewId: string, item: QuestionEvaluationDto, evaluatorId: string): Promise<void> {
    const answer = await tx.$queryRaw<Array<{ id: string; interview_question_id: string }>>`
      SELECT id, interview_question_id FROM rms.interview_answers
       WHERE tenant_id = ${tenantId}::uuid AND id = ${item.interviewAnswerId}::uuid AND interview_id = ${interviewId}::uuid
    `;
    if (!answer[0]) throw new ValidationException([{ field: 'questionEvaluations', message: 'An answer does not belong to this interview.' }]);
    if (item.ratingType === 'ONE_TO_FIVE') {
      await tx.$executeRaw`
        INSERT INTO rms.question_evaluations
          (id, tenant_id, candidate_evaluation_id, interview_answer_id, interview_question_id,
           rating_type, rating_value, awarded_score, comments, evaluated_at, created_by)
        VALUES (${randomUUID()}::uuid, ${tenantId}::uuid, ${evaluationId}::uuid, ${item.interviewAnswerId}::uuid,
          ${answer[0].interview_question_id}::uuid, 'ONE_TO_FIVE', ${item.ratingValue ?? null},
          ${item.awardedScore ?? null}, ${item.comments ?? null}, now(), ${evaluatorId}::uuid)
      `;
      return;
    }

    await tx.$executeRaw`
      INSERT INTO rms.question_evaluations
        (id, tenant_id, candidate_evaluation_id, interview_answer_id, interview_question_id,
         rating_type, is_correct, awarded_score, comments, evaluated_at, created_by)
      VALUES (${randomUUID()}::uuid, ${tenantId}::uuid, ${evaluationId}::uuid, ${item.interviewAnswerId}::uuid,
        ${answer[0].interview_question_id}::uuid, 'CORRECT_INCORRECT', ${item.isCorrect ?? null},
        ${item.awardedScore ?? null}, ${item.comments ?? null}, now(), ${evaluatorId}::uuid)
    `;
  }

  private async loadEvaluation(tx: TenantTx, evaluationId: string): Promise<EvaluationDetail> {
    const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`
      SELECT e.*, u.first_name, u.last_name
        FROM rms.candidate_evaluations e
        JOIN rms.users u ON u.id = e.evaluator_user_id
       WHERE e.id = ${evaluationId}::uuid
    `;
    if (!rows[0]) throw new NotFoundException('Evaluation');
    const row = rows[0];
    const questions = await tx.$queryRaw<Array<Record<string, unknown>> >`
      SELECT id, interview_question_id, rating_type, is_correct, rating_value, awarded_score, comments
        FROM rms.question_evaluations WHERE candidate_evaluation_id = ${evaluationId}::uuid ORDER BY created_at
    `;
    return {
      id: String(row.id), evaluatorUserId: String(row.evaluator_user_id), evaluatorName: `${String(row.first_name)} ${String(row.last_name)}`.trim(),
      evaluationStatus: row.evaluation_status as EvaluationDetail['evaluationStatus'], technicalRating: row.technical_rating as number | null,
      communicationRating: row.communication_rating as number | null, problemSolvingRating: row.problem_solving_rating as number | null,
      culturalFitRating: row.cultural_fit_rating as number | null, overallRating: row.overall_rating as number | null,
      recommendation: row.recommendation as EvaluationDetail['recommendation'], recommendFurtherInterview: Boolean(row.recommend_further_interview),
      submittedAt: row.submitted_at instanceof Date ? row.submitted_at.toISOString() : null, interviewId: String(row.interview_id),
      candidateJobApplicationId: String(row.candidate_job_application_id), manualScoreTotal: row.manual_score_total == null ? null : Number(row.manual_score_total),
      strengths: row.strengths as string | null, weaknesses: row.weaknesses as string | null, finalComments: row.final_comments as string | null,
      questionEvaluations: questions.map((question) => ({ id: String(question.id), interviewQuestionId: String(question.interview_question_id), ratingType: question.rating_type as EvaluationDetail['questionEvaluations'][number]['ratingType'], isCorrect: question.is_correct as boolean | null, ratingValue: question.rating_value as number | null, awardedScore: question.awarded_score == null ? null : Number(question.awarded_score), comments: question.comments as string | null })),
      createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date().toISOString(), createdBy: row.created_by as string | null,
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : null, updatedBy: row.updated_by as string | null, version: Number(row.version),
    };
  }

  async listQuestions(query: QuestionListQueryDto) {
    const { column } = resolveSort(query.sortBy, QUESTION_SORTABLE, 'q.created_at');
    const direction = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const search = query.search ? `%${query.search}%` : null;

    return this.transactions.run(async (tx) => {
      const filter = `WHERE q.is_deleted = FALSE
        AND ($1::text IS NULL OR q.question_type = $1::text)
        AND ($2::text IS NULL OR q.question_text ILIKE $2 OR q.question_code ILIKE $2)
        AND ($3::boolean IS NULL OR q.is_active = $3::boolean)`;
      const rows = await tx.$queryRawUnsafe<QuestionRow[]>(
        `SELECT q.id, q.question_code, q.question_text, q.question_html, q.question_type,
          q.technology_entry_id, q.category, q.difficulty_level, q.rating_type,
          q.max_score, q.timer_seconds, q.max_video_seconds, q.max_answer_characters,
          q.auto_scored, q.is_active, q.question_version, q.tags,
          q.reviewer_explanation, q.model_answer, q.created_at, q.created_by,
          q.updated_at, q.updated_by, q.version, le.display_name AS technology,
                (SELECT count(*)::text FROM rms.question_set_questions x
                  WHERE x.question_id = q.id AND x.is_deleted = FALSE) AS used_in_set_count
           FROM rms.question_bank q
           LEFT JOIN rms.lookup_entries le ON le.id = q.technology_entry_id
          ${filter}
          ORDER BY ${column} ${direction}
          LIMIT $4 OFFSET $5`,
        query.questionType ?? null,
        search,
        null,
        query.take,
        query.skip
      );
      const total = await tx.$queryRawUnsafe<Array<{ total: string }>>(
        `SELECT count(*)::text AS total FROM rms.question_bank q ${filter}`,
        query.questionType ?? null,
        search,
        null
      );
      return paginate(rows.map((row) => this.toQuestionSummary(row)), Number(total[0]?.total ?? 0), query as PageQueryDto);
    });
  }

  async getQuestion(id: string): Promise<QuestionDetail> {
    return this.transactions.run(async (tx) => {
      const row = await this.loadQuestion(tx, id);
      const options = await tx.$queryRaw<Array<{ id: string; option_label: string; option_text: string; display_order: number }>>`
        SELECT id, option_label, option_text, display_order
          FROM rms.question_options
         WHERE question_id = ${id}::uuid AND is_deleted = FALSE
         ORDER BY display_order, option_label
      `;
      const correct = await tx.$queryRaw<Array<{ option_label: string }>>`
        SELECT o.option_label
          FROM rms.question_correct_options c
          JOIN rms.question_options o ON o.id = c.question_option_id
         WHERE c.question_id = ${id}::uuid AND o.is_deleted = FALSE
         ORDER BY o.display_order
      `;
      return {
        ...this.toQuestionSummary(row),
        technologyEntryId: row.technology_entry_id,
        questionHtml: row.question_html,
        maxVideoSeconds: row.max_video_seconds,
        maxAnswerCharacters: row.max_answer_characters,
        options: options.map((option) => ({ id: option.id, optionLabel: option.option_label, optionText: option.option_text, displayOrder: option.display_order })),
        correctOptionLabels: correct.map((option) => option.option_label),
        reviewerExplanation: row.reviewer_explanation,
        modelAnswer: row.model_answer,
        createdAt: row.created_at.toISOString(),
        createdBy: row.created_by,
        updatedAt: row.updated_at?.toISOString() ?? null,
        updatedBy: row.updated_by,
        version: row.version,
      };
    });
  }

  async createQuestion(dto: CreateQuestionDto): Promise<QuestionDetail> {
    this.validateQuestionPayload(dto);
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();
    const id = randomUUID();

    await this.transactions.run(async (tx) => {
      const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM rms.question_bank
         WHERE question_code = ${dto.questionCode} AND is_deleted = FALSE LIMIT 1
      `;
      if (duplicate[0]) throw new ConflictException('A question with that code already exists.');

      await tx.$executeRaw`
        INSERT INTO rms.question_bank
          (id, tenant_id, question_code, question_text, question_html, question_type,
           technology_entry_id, category, difficulty_level, rating_type, max_score,
           timer_seconds, max_video_seconds, max_answer_characters, auto_scored,
           reviewer_explanation, model_answer, tags, created_by)
        VALUES (${id}::uuid, ${tenantId}::uuid, ${dto.questionCode}, ${dto.questionText},
           ${dto.questionHtml ?? null}, ${dto.questionType}, ${dto.technologyEntryId ?? null}::uuid,
           ${dto.category ?? null}, ${dto.difficultyLevel}, ${dto.ratingType}, ${dto.maxScore},
           ${dto.timerSeconds ?? null}, ${dto.maxVideoSeconds ?? null}, ${dto.maxAnswerCharacters ?? null},
           ${dto.autoScored ?? false}, ${dto.reviewerExplanation ?? null}, ${dto.modelAnswer ?? null},
           ${dto.tags ?? []}::text[], ${actorId}::uuid)
      `;
      await this.replaceOptions(tx, id, dto, actorId);
      await this.audit.record(tx, { action: 'question.created', entityType: 'question_bank', entityId: id, entityLabel: dto.questionCode });
    });
    return this.getQuestion(id);
  }

  async updateQuestion(id: string, dto: UpdateQuestionDto): Promise<QuestionDetail> {
    this.validateQuestionPayload(dto);
    const actorId = this.context.userId ?? null;

    await this.transactions.run(async (tx) => {
      const existing = await this.loadQuestion(tx, id);
      const used = await tx.$queryRaw<Array<{ count: string }>>`
        SELECT count(*)::text AS count FROM rms.question_set_questions
         WHERE question_id = ${id}::uuid AND is_deleted = FALSE
      `;
      if (Number(used[0]?.count ?? 0) > 0) {
        throw new ConflictException('A question used in a set is immutable; create a new question version instead.');
      }
      const changed = await tx.$executeRaw`
        UPDATE rms.question_bank SET question_code = ${dto.questionCode}, question_text = ${dto.questionText},
          question_html = ${dto.questionHtml ?? null}, question_type = ${dto.questionType},
          technology_entry_id = ${dto.technologyEntryId ?? null}::uuid, category = ${dto.category ?? null},
          difficulty_level = ${dto.difficultyLevel}, rating_type = ${dto.ratingType}, max_score = ${dto.maxScore},
          timer_seconds = ${dto.timerSeconds ?? null}, max_video_seconds = ${dto.maxVideoSeconds ?? null},
          max_answer_characters = ${dto.maxAnswerCharacters ?? null}, auto_scored = ${dto.autoScored ?? false},
          reviewer_explanation = ${dto.reviewerExplanation ?? null}, model_answer = ${dto.modelAnswer ?? null},
          tags = ${dto.tags ?? []}::text[], updated_by = ${actorId}::uuid
         WHERE id = ${id}::uuid AND is_deleted = FALSE AND version = ${dto.version}
      `;
      if (changed === 0) throw new ConflictException('The question was changed by someone else.');
      await this.replaceOptions(tx, id, dto, actorId);
      await this.audit.record(tx, { action: 'question.updated', entityType: 'question_bank', entityId: id, entityLabel: existing.question_code });
    });
    return this.getQuestion(id);
  }

  async listSets(query: QuestionSetListQueryDto) {
    const { column } = resolveSort(query.sortBy, SET_SORTABLE, 's.created_at');
    const direction = query.sortDir === 'asc' ? 'ASC' : 'DESC';
    const search = query.search ? `%${query.search}%` : null;
    return this.transactions.run(async (tx) => {
      const filter = `WHERE s.is_deleted = FALSE AND ($1::text IS NULL OR s.name ILIKE $1 OR s.set_code ILIKE $1)`;
      const rows = await tx.$queryRawUnsafe<Array<Record<string, unknown>>>(
        `SELECT s.*, le.display_name AS technology, ex.display_name AS experience_level,
          (SELECT draft.id FROM rms.question_set_versions draft
            WHERE draft.question_set_id = s.id AND draft.status = 'DRAFT' AND draft.is_deleted = FALSE
            ORDER BY draft.version_number DESC LIMIT 1) AS draft_version_id,
                v.total_questions, v.total_score, v.time_limit_minutes
           FROM rms.question_sets s
           LEFT JOIN rms.lookup_entries le ON le.id = s.technology_entry_id
           LEFT JOIN rms.lookup_entries ex ON ex.id = s.experience_level_entry_id
           LEFT JOIN rms.question_set_versions v ON v.id = s.current_version_id
          ${filter} ORDER BY ${column} ${direction} LIMIT $2 OFFSET $3`,
        search,
        query.take,
        query.skip
      );
      const total = await tx.$queryRawUnsafe<Array<{ total: string }>>(`SELECT count(*)::text AS total FROM rms.question_sets s ${filter}`, search);
      return paginate(rows.map((row) => this.toSetSummary(row)), Number(total[0]?.total ?? 0), query as PageQueryDto);
    });
  }

  async createSet(dto: CreateQuestionSetDto): Promise<QuestionSetSummary> {
    const id = randomUUID();
    const versionId = randomUUID();
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();
    await this.transactions.run(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO rms.question_sets (id, tenant_id, set_code, name, description, technology_entry_id, experience_level_entry_id, created_by)
        VALUES (${id}::uuid, ${tenantId}::uuid, app.next_reference_number('QSET', ${tenantId}::uuid), ${dto.name}, ${dto.description ?? null}, ${dto.technologyEntryId ?? null}::uuid, ${dto.experienceLevelEntryId ?? null}::uuid, ${actorId}::uuid)
      `;
      await tx.$executeRaw`
        INSERT INTO rms.question_set_versions (id, tenant_id, question_set_id, version_number, created_by)
        VALUES (${versionId}::uuid, ${tenantId}::uuid, ${id}::uuid, 1, ${actorId}::uuid)
      `;
      await this.audit.record(tx, { action: 'question_set.created', entityType: 'question_set', entityId: id, entityLabel: dto.name });
    });
    return this.getSet(id);
  }

  async updateSet(id: string, dto: UpdateQuestionSetDto): Promise<QuestionSetSummary> {
    const actorId = this.context.userId ?? null;
    await this.transactions.run(async (tx) => {
      const current = await tx.$queryRaw<Array<{ name: string; status: string }>>`
        SELECT name, status FROM rms.question_sets WHERE id = ${id}::uuid AND is_deleted = FALSE
      `;
      if (!current[0]) throw new NotFoundException('Question set');
      if (current[0].status === 'RETIRED') throw new ConflictException('A retired question set cannot be edited.');
      const changed = await tx.$executeRaw`
        UPDATE rms.question_sets
           SET name = ${dto.name}, description = ${dto.description ?? null},
               technology_entry_id = ${dto.technologyEntryId ?? null}::uuid,
               experience_level_entry_id = ${dto.experienceLevelEntryId ?? null}::uuid,
               updated_by = ${actorId}::uuid, version = version + 1
         WHERE id = ${id}::uuid AND is_deleted = FALSE AND version = ${dto.version}
      `;
      if (changed === 0) throw new ConflictException('The question set was changed by someone else.');
      await this.audit.record(tx, { action: 'question_set.updated', entityType: 'question_set', entityId: id, entityLabel: dto.name });
    });
    return this.getSet(id);
  }

  async getSet(id: string): Promise<QuestionSetSummary> {
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`
         SELECT s.*, le.display_name AS technology, ex.display_name AS experience_level,
           (SELECT draft.id FROM rms.question_set_versions draft
             WHERE draft.question_set_id = s.id AND draft.status = 'DRAFT' AND draft.is_deleted = FALSE
             ORDER BY draft.version_number DESC LIMIT 1) AS draft_version_id,
               v.total_questions, v.total_score, v.time_limit_minutes
          FROM rms.question_sets s
          LEFT JOIN rms.lookup_entries le ON le.id = s.technology_entry_id
          LEFT JOIN rms.lookup_entries ex ON ex.id = s.experience_level_entry_id
          LEFT JOIN rms.question_set_versions v ON v.id = s.current_version_id
         WHERE s.id = ${id}::uuid AND s.is_deleted = FALSE
      `;
      if (!rows[0]) throw new NotFoundException('Question set');
      return this.toSetSummary(rows[0]);
    });
  }

  async listVersions(setId: string): Promise<QuestionSetVersionSummary[]> {
    return this.transactions.run(async (tx) => {
      const set = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM rms.question_sets WHERE id = ${setId}::uuid AND is_deleted = FALSE
      `;
      if (!set[0]) throw new NotFoundException('Question set');
      const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`
        SELECT id, version_number, status, total_score, total_questions, time_limit_minutes,
               passing_score, published_at, created_at
          FROM rms.question_set_versions
         WHERE question_set_id = ${setId}::uuid AND is_deleted = FALSE
         ORDER BY version_number DESC
      `;
      return rows.map((row) => ({
        id: String(row.id),
        versionNumber: Number(row.version_number),
        status: row.status as QuestionSetVersionSummary['status'],
        totalScore: Number(row.total_score),
        totalQuestions: Number(row.total_questions),
        timeLimitMinutes: row.time_limit_minutes as number | null,
        passingScore: row.passing_score === null ? null : Number(row.passing_score),
        publishedAt: row.published_at instanceof Date ? row.published_at.toISOString() : null,
        createdAt: (row.created_at as Date).toISOString(),
      }));
    });
  }

  async createVersion(setId: string, dto: CreateVersionDto): Promise<QuestionSetVersionDetail> {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();
    const id = randomUUID();
    await this.transactions.run(async (tx) => {
      const set = await tx.$queryRaw<Array<{ latest_version_number: number; status: string }>>`
        SELECT latest_version_number, status FROM rms.question_sets WHERE id = ${setId}::uuid AND is_deleted = FALSE
      `;
      if (!set[0]) throw new NotFoundException('Question set');
      if (set[0].status === 'RETIRED') throw new ConflictException('A retired question set cannot receive another version.');
      await tx.$executeRaw`
        INSERT INTO rms.question_set_versions
          (id, tenant_id, question_set_id, version_number, time_limit_minutes, passing_score,
           navigation_mode, shuffle_questions, shuffle_options, allow_resume, instructions, created_by)
        VALUES (${id}::uuid, ${tenantId}::uuid, ${setId}::uuid, ${set[0].latest_version_number + 1},
          ${dto.timeLimitMinutes ?? null}, ${dto.passingScore ?? null}, ${dto.navigationMode ?? 'ONE_AT_A_TIME'},
          ${dto.shuffleQuestions ?? false}, ${dto.shuffleOptions ?? true}, ${dto.allowResume ?? true}, ${dto.instructions ?? null}, ${actorId}::uuid)
      `;
      await tx.$executeRaw`UPDATE rms.question_sets SET latest_version_number = ${set[0].latest_version_number + 1}, updated_by = ${actorId}::uuid WHERE id = ${setId}::uuid`;
    });
    return this.getVersion(id);
  }

  async updateVersion(versionId: string, dto: UpdateVersionDto): Promise<QuestionSetVersionDetail> {
    const actorId = this.context.userId ?? null;
    await this.transactions.run(async (tx) => {
      const current = await tx.$queryRaw<Array<{ total_score: unknown; passing_score: unknown; version: number; time_limit_minutes: number | null; navigation_mode: string; shuffle_questions: boolean; shuffle_options: boolean; allow_resume: boolean; instructions: string | null }>>`
        SELECT total_score, passing_score, version, time_limit_minutes, navigation_mode,
               shuffle_questions, shuffle_options, allow_resume, instructions
          FROM rms.question_set_versions
         WHERE id = ${versionId}::uuid AND status = 'DRAFT' AND is_deleted = FALSE
      `;
      if (!current[0]) throw new ConflictException('Only draft question-set versions can be edited.');
      if (dto.passingScore !== undefined && dto.passingScore !== null && dto.passingScore > Number(current[0].total_score)) {
        throw new ValidationException([{ field: 'passingScore', message: 'Passing score cannot exceed total score.' }]);
      }
      const changed = await tx.$executeRaw`
        UPDATE rms.question_set_versions
           SET time_limit_minutes = ${dto.timeLimitMinutes === undefined ? current[0].time_limit_minutes : dto.timeLimitMinutes},
               passing_score = ${dto.passingScore === undefined ? (current[0].passing_score === null ? null : Number(current[0].passing_score)) : dto.passingScore},
               navigation_mode = ${dto.navigationMode ?? current[0].navigation_mode},
               shuffle_questions = ${dto.shuffleQuestions ?? current[0].shuffle_questions},
               shuffle_options = ${dto.shuffleOptions ?? current[0].shuffle_options},
               allow_resume = ${dto.allowResume ?? current[0].allow_resume},
               instructions = ${dto.instructions === undefined ? current[0].instructions : dto.instructions},
               updated_by = ${actorId}::uuid, version = version + 1
         WHERE id = ${versionId}::uuid AND status = 'DRAFT' AND is_deleted = FALSE AND version = ${dto.version}
      `;
      if (changed === 0) throw new ConflictException('The draft version was changed by someone else.');
      await this.audit.record(tx, { action: 'question_set.version_updated', entityType: 'question_set_version', entityId: versionId });
    });
    return this.getVersion(versionId);
  }

  async addVersionQuestion(versionId: string, dto: AddVersionQuestionDto): Promise<QuestionSetVersionDetail> {
    const actorId = this.context.userId ?? null;
    const tenantId = this.context.requireTenantId();
    await this.transactions.run(async (tx) => {
      const version = await this.getDraftVersionRow(tx, versionId);
      const question = await tx.$queryRaw<Array<{ id: string; max_score: unknown }>>`
        SELECT id, max_score FROM rms.question_bank WHERE id = ${dto.questionId}::uuid AND is_deleted = FALSE AND is_active = TRUE
      `;
      if (!question[0]) throw new NotFoundException('Question');
      const questionPoints = Number(question[0].max_score);
      const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM rms.question_set_questions WHERE question_set_version_id = ${version.id}::uuid AND question_id = ${dto.questionId}::uuid AND is_deleted = FALSE
      `;
      if (duplicate[0]) throw new ConflictException('That question is already in this version.');
      const orderOffset = 1_000_000;
      await tx.$executeRaw`
        UPDATE rms.question_set_questions
           SET display_order = display_order + ${orderOffset}
         WHERE question_set_version_id = ${version.id}::uuid
           AND is_deleted = FALSE
           AND display_order >= ${dto.displayOrder}
      `;
      await tx.$executeRaw`
        UPDATE rms.question_set_questions
           SET display_order = display_order - ${orderOffset - 1}
         WHERE question_set_version_id = ${version.id}::uuid
           AND is_deleted = FALSE
           AND display_order >= ${dto.displayOrder + orderOffset}
      `;
      await tx.$executeRaw`
        INSERT INTO rms.question_set_questions
          (id, tenant_id, question_set_version_id, question_id, display_order, points, timer_seconds_override, is_mandatory, section_name, created_by)
        VALUES (gen_random_uuid(), ${tenantId}::uuid, ${versionId}::uuid, ${dto.questionId}::uuid, ${dto.displayOrder}, ${questionPoints}, ${dto.timerSecondsOverride ?? null}, ${dto.isMandatory ?? true}, ${dto.sectionName ?? null}, ${actorId}::uuid)
      `;
      await this.refreshVersionTotals(tx, versionId);
    });
    return this.getVersion(versionId);
  }

  async updateVersionQuestion(versionId: string, questionRowId: string, dto: UpdateVersionQuestionDto): Promise<QuestionSetVersionDetail> {
    const actorId = this.context.userId ?? null;
    await this.transactions.run(async (tx) => {
      await this.getDraftVersionRow(tx, versionId);
      let replacementQuestionId: string | null = null;
      if (dto.question) {
        this.validateQuestionPayload(dto.question);
        const duplicate = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM rms.question_bank
           WHERE upper(question_code) = upper(${dto.question.questionCode}) AND is_deleted = FALSE
        `;
        if (duplicate[0]) throw new ConflictException('A question with that code already exists.');
        const source = await tx.$queryRaw<Array<{ question_version: number }>>`
          SELECT q.question_version
            FROM rms.question_set_questions x
            JOIN rms.question_bank q ON q.id = x.question_id
           WHERE x.id = ${questionRowId}::uuid AND x.question_set_version_id = ${versionId}::uuid
             AND x.is_deleted = FALSE
        `;
        if (!source[0]) throw new NotFoundException('Question in draft version');
        replacementQuestionId = randomUUID();
        const tenantId = this.context.requireTenantId();
        await tx.$executeRaw`
          INSERT INTO rms.question_bank
            (id, tenant_id, question_code, question_text, question_html, question_type,
             technology_entry_id, category, difficulty_level, rating_type, max_score,
             timer_seconds, max_video_seconds, max_answer_characters, auto_scored,
             reviewer_explanation, model_answer, tags, question_version, created_by)
          VALUES (${replacementQuestionId}::uuid, ${tenantId}::uuid, ${dto.question.questionCode},
             ${dto.question.questionText}, ${dto.question.questionHtml ?? null}, ${dto.question.questionType},
             ${dto.question.technologyEntryId ?? null}::uuid, ${dto.question.category ?? null},
             ${dto.question.difficultyLevel}, ${dto.question.ratingType}, ${dto.question.maxScore},
             ${dto.question.timerSeconds ?? null}, ${dto.question.maxVideoSeconds ?? null},
             ${dto.question.maxAnswerCharacters ?? null}, ${dto.question.autoScored ?? false},
             ${dto.question.reviewerExplanation ?? null}, ${dto.question.modelAnswer ?? null},
             ${dto.question.tags ?? []}::text[], ${source[0].question_version + 1}, ${actorId}::uuid)
        `;
        await this.replaceOptions(tx, replacementQuestionId, dto.question, actorId);
        await this.audit.record(tx, { action: 'question.created_from_draft_edit', entityType: 'question_bank', entityId: replacementQuestionId, entityLabel: dto.question.questionCode });
      }
      const changed = await tx.$executeRaw`
        UPDATE rms.question_set_questions
           SET question_id = COALESCE(${replacementQuestionId}::uuid, question_id),
               points = ${dto.points}, display_order = ${dto.displayOrder},
               timer_seconds_override = ${dto.timerSecondsOverride ?? null},
               is_mandatory = ${dto.isMandatory ?? true}, section_name = ${dto.sectionName ?? null},
               updated_by = ${actorId}::uuid, version = version + 1
         WHERE id = ${questionRowId}::uuid AND question_set_version_id = ${versionId}::uuid
           AND is_deleted = FALSE AND version = ${dto.version}
      `;
      if (changed === 0) throw new ConflictException('The question in this draft was changed by someone else.');
      await this.refreshVersionTotals(tx, versionId);
    });
    return this.getVersion(versionId);
  }

  async removeVersionQuestion(versionId: string, questionRowId: string): Promise<QuestionSetVersionDetail> {
    const actorId = this.context.userId ?? null;
    await this.transactions.run(async (tx) => {
      await this.getDraftVersionRow(tx, versionId);
      const changed = await tx.$executeRaw`
        UPDATE rms.question_set_questions
           SET is_deleted = TRUE, deleted_at = now(), deleted_by = ${actorId}::uuid,
               updated_by = ${actorId}::uuid, version = version + 1
         WHERE id = ${questionRowId}::uuid AND question_set_version_id = ${versionId}::uuid AND is_deleted = FALSE
      `;
      if (changed === 0) throw new NotFoundException('Question in draft version');
      await this.refreshVersionTotals(tx, versionId);
    });
    return this.getVersion(versionId);
  }

  async publishVersion(versionId: string): Promise<QuestionSetVersionDetail> {
    const actorId = this.context.userId ?? null;
    await this.transactions.run(async (tx) => {
      const version = await this.getDraftVersionRow(tx, versionId);
      const totals = await tx.$queryRaw<Array<{ count: string; score: unknown }>>`
        SELECT count(*)::text AS count, COALESCE(sum(points), 0) AS score FROM rms.question_set_questions WHERE question_set_version_id = ${versionId}::uuid AND is_deleted = FALSE
      `;
      const count = Number(totals[0]?.count ?? 0);
      const score = Number(totals[0]?.score ?? 0);
      if (count === 0) throw new ConflictException('A question set version must contain at least one question.');
      if (version.passing_score !== null && Number(version.passing_score) > score) throw new ValidationException([{ field: 'passingScore', message: 'Passing score cannot exceed total score.' }]);
      await tx.$executeRaw`
        UPDATE rms.question_set_versions SET status = 'PUBLISHED', total_questions = ${count}, total_score = ${score}, published_at = now(), published_by = ${actorId}::uuid
         WHERE id = ${versionId}::uuid AND status = 'DRAFT'
      `;
      await tx.$executeRaw`
        UPDATE rms.question_sets SET status = 'PUBLISHED', current_version_id = ${versionId}::uuid, updated_by = ${actorId}::uuid
         WHERE id = ${version.question_set_id}::uuid
      `;
      await this.audit.record(tx, { action: 'question_set.published', entityType: 'question_set_version', entityId: versionId });
    });
    return this.getVersion(versionId);
  }

  async getVersion(versionId: string): Promise<QuestionSetVersionDetail> {
    return this.transactions.run(async (tx) => {
      const rows = await tx.$queryRaw<Array<Record<string, unknown>> >`
        SELECT v.*, s.name AS set_name
          FROM rms.question_set_versions v JOIN rms.question_sets s ON s.id = v.question_set_id
         WHERE v.id = ${versionId}::uuid AND v.is_deleted = FALSE
      `;
      const row = rows[0];
      if (!row) throw new NotFoundException('Question set version');
      const questions = await tx.$queryRaw<Array<Record<string, unknown>> >`
         SELECT x.id, x.question_id, q.question_code, q.question_text, q.question_type,
           x.display_order, x.points, x.timer_seconds_override, x.is_mandatory, x.section_name, x.version
          FROM rms.question_set_questions x JOIN rms.question_bank q ON q.id = x.question_id
         WHERE x.question_set_version_id = ${versionId}::uuid AND x.is_deleted = FALSE
         ORDER BY x.display_order
      `;
      return {
        id: String(row.id), questionSetId: String(row.question_set_id), versionNumber: Number(row.version_number),
        status: row.status as QuestionSetVersionDetail['status'], totalScore: Number(row.total_score), totalQuestions: Number(row.total_questions),
        timeLimitMinutes: row.time_limit_minutes as number | null, passingScore: row.passing_score === null ? null : Number(row.passing_score),
        navigationMode: row.navigation_mode as QuestionSetVersionDetail['navigationMode'], shuffleQuestions: Boolean(row.shuffle_questions),
        shuffleOptions: Boolean(row.shuffle_options), allowResume: Boolean(row.allow_resume), instructions: row.instructions as string | null,
        publishedAt: row.published_at instanceof Date ? row.published_at.toISOString() : null, publishedBy: row.published_by as string | null,
        isEditable: row.status === 'DRAFT',
        questions: questions.map((q) => ({ id: String(q.id), questionId: String(q.question_id), questionCode: String(q.question_code), questionText: String(q.question_text), questionType: q.question_type as QuestionDetail['questionType'], displayOrder: Number(q.display_order), points: Number(q.points), timerSecondsOverride: q.timer_seconds_override as number | null, isMandatory: Boolean(q.is_mandatory), sectionName: q.section_name as string | null, version: Number(q.version) })),
        createdAt: (row.created_at as Date).toISOString(), createdBy: row.created_by as string | null,
        updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : null, updatedBy: row.updated_by as string | null, version: Number(row.version),
      };
    });
  }

  private async loadQuestion(tx: TenantTx, id: string): Promise<QuestionRow> {
    const rows = await tx.$queryRaw<QuestionRow[]>`
            SELECT q.id, q.question_code, q.question_text, q.question_html, q.question_type,
              q.technology_entry_id, q.category, q.difficulty_level, q.rating_type,
              q.max_score, q.timer_seconds, q.max_video_seconds, q.max_answer_characters,
              q.auto_scored, q.is_active, q.question_version, q.tags,
              q.reviewer_explanation, q.model_answer, q.created_at, q.created_by,
              q.updated_at, q.updated_by, q.version, le.display_name AS technology,
             (SELECT count(*)::text FROM rms.question_set_questions x WHERE x.question_id = q.id AND x.is_deleted = FALSE) AS used_in_set_count
        FROM rms.question_bank q LEFT JOIN rms.lookup_entries le ON le.id = q.technology_entry_id
       WHERE q.id = ${id}::uuid AND q.is_deleted = FALSE
    `;
    if (!rows[0]) throw new NotFoundException('Question');
    return rows[0];
  }

  private async replaceOptions(tx: TenantTx, questionId: string, dto: CreateQuestionDto, actorId: string | null): Promise<void> {
    const tenantId = this.context.requireTenantId();
    const options = dto.options ?? [];
    if (dto.questionType.includes('CHOICE') && options.length < 2) throw new ValidationException([{ field: 'options', message: 'Choice questions require at least two options.' }]);
    await tx.$executeRaw`
      UPDATE rms.question_bank
         SET question_type = 'MULTIPLE_CHOICE', auto_scored = FALSE
       WHERE id = ${questionId}::uuid
    `;
    await tx.$executeRaw`DELETE FROM rms.question_correct_options WHERE question_id = ${questionId}::uuid`;
    await tx.$executeRaw`UPDATE rms.question_options SET is_deleted = TRUE, deleted_by = ${actorId}::uuid WHERE question_id = ${questionId}::uuid AND is_deleted = FALSE`;
    for (const option of options) {
      const id = randomUUID();
      await tx.$executeRaw`INSERT INTO rms.question_options (id, tenant_id, question_id, option_label, option_text, display_order, created_by) VALUES (${id}::uuid, ${tenantId}::uuid, ${questionId}::uuid, ${option.optionLabel}, ${option.optionText}, ${option.displayOrder}, ${actorId}::uuid)`;
      if ((dto.correctOptionLabels ?? []).includes(option.optionLabel)) {
        await tx.$executeRaw`INSERT INTO rms.question_correct_options (tenant_id, question_id, question_option_id, created_by) VALUES (${tenantId}::uuid, ${questionId}::uuid, ${id}::uuid, ${actorId}::uuid)`;
      }
    }
    if (dto.questionType.includes('CHOICE') && (dto.correctOptionLabels ?? []).length === 0) throw new ValidationException([{ field: 'correctOptionLabels', message: 'Choice questions require a correct option.' }]);
    await tx.$executeRaw`
      UPDATE rms.question_bank
         SET question_type = ${dto.questionType}, auto_scored = ${dto.autoScored ?? false}
       WHERE id = ${questionId}::uuid
    `;
  }

  private validateQuestionPayload(dto: CreateQuestionDto): void {
    if (dto.autoScored && !dto.questionType.includes('CHOICE')) throw new ValidationException([{ field: 'autoScored', message: 'Only choice questions can be auto-scored.' }]);
    if (dto.questionType === 'SINGLE_CHOICE' && (dto.correctOptionLabels?.length ?? 0) > 1) throw new ValidationException([{ field: 'correctOptionLabels', message: 'Single-choice questions have one correct option.' }]);
  }

  private async getDraftVersionRow(tx: TenantTx, id: string): Promise<{ id: string; question_set_id: string; passing_score: unknown }> {
    const rows = await tx.$queryRaw<Array<{ id: string; question_set_id: string; passing_score: unknown }>>`SELECT id, question_set_id, passing_score FROM rms.question_set_versions WHERE id = ${id}::uuid AND status = 'DRAFT' AND is_deleted = FALSE`;
    if (!rows[0]) throw new ConflictException('Only draft question-set versions can be edited.');
    return rows[0];
  }

  private async refreshVersionTotals(tx: TenantTx, versionId: string): Promise<void> {
    await tx.$executeRaw`UPDATE rms.question_set_versions SET total_questions = (SELECT count(*) FROM rms.question_set_questions WHERE question_set_version_id = ${versionId}::uuid AND is_deleted = FALSE), total_score = (SELECT COALESCE(sum(points), 0) FROM rms.question_set_questions WHERE question_set_version_id = ${versionId}::uuid AND is_deleted = FALSE) WHERE id = ${versionId}::uuid`;
  }

  private toQuestionSummary(row: QuestionRow): QuestionSummary {
    return { id: row.id, questionCode: row.question_code, questionText: row.question_text, questionType: row.question_type as QuestionSummary['questionType'], technology: row.technology, category: row.category, difficultyLevel: row.difficulty_level as QuestionSummary['difficultyLevel'], ratingType: row.rating_type as QuestionSummary['ratingType'], maxScore: Number(row.max_score), timerSeconds: row.timer_seconds, autoScored: row.auto_scored, isActive: row.is_active, questionVersion: row.question_version, usedInSetCount: Number(row.used_in_set_count), tags: row.tags ?? [] };
  }

  private toSetSummary(row: Record<string, unknown>): QuestionSetSummary {
    return { id: String(row.id), setCode: String(row.set_code), name: String(row.name), description: row.description as string | null, technology: row.technology as string | null, experienceLevel: row.experience_level as string | null, status: row.status as QuestionSetSummary['status'], latestVersionNumber: Number(row.latest_version_number), currentVersionId: row.current_version_id as string | null, draftVersionId: row.draft_version_id as string | null, version: Number(row.version), totalQuestions: Number(row.total_questions ?? 0), totalScore: Number(row.total_score ?? 0), timeLimitMinutes: row.time_limit_minutes as number | null };
  }
}
