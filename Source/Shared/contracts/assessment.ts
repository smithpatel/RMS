import type {
  AnswerStatus,
  DecisionStage,
  DifficultyLevel,
  EvaluationStatus,
  HiringDecision,
  InterviewStatus,
  InterviewType,
  NavigationMode,
  OfferStatus,
  OnboardingStatus,
  QuestionSetStatus,
  QuestionType,
  RatingType,
  Recommendation,
} from '../types/enums.js';
import type { AuditFields } from './core.js';

/**
 * Assessment, evaluation and offer contracts.
 *
 * ANSWER KEY BOUNDARY
 * -------------------
 * `CandidateQuestionView` is the ONLY shape ever serialised to a candidate. It
 * has no correctness field of any kind, and the server builds it from a
 * dedicated projection - it is never a filtered copy of the reviewer shape, so
 * a forgotten `delete` cannot leak the key.
 * `ReviewerQuestionView` carries the key and is reachable only through
 * interview.review / interview.evaluate.
 */

// ---------------------------------------------------------------------------
// Question bank
// ---------------------------------------------------------------------------

export interface QuestionOption {
  id: string;
  optionLabel: string;
  optionText: string;
  displayOrder: number;
}

export interface QuestionSummary {
  id: string;
  questionCode: string;
  questionText: string;
  questionType: QuestionType;
  technology: string | null;
  category: string | null;
  difficultyLevel: DifficultyLevel;
  ratingType: RatingType;
  maxScore: number;
  timerSeconds: number | null;
  autoScored: boolean;
  isActive: boolean;
  questionVersion: number;
  usedInSetCount: number;
  tags: string[];
}

export interface QuestionDetail extends QuestionSummary, AuditFields {
  technologyEntryId: string | null;
  questionHtml: string | null;
  maxVideoSeconds: number | null;
  maxAnswerCharacters: number | null;
  options: QuestionOption[];
  /** Author/reviewer only. Requires question.read; never reachable from a candidate route. */
  correctOptionLabels: string[];
  reviewerExplanation: string | null;
  modelAnswer: string | null;
}

// ---------------------------------------------------------------------------
// Question sets
// ---------------------------------------------------------------------------

export interface QuestionSetSummary {
  id: string;
  setCode: string;
  name: string;
  description: string | null;
  technology: string | null;
  experienceLevel: string | null;
  status: QuestionSetStatus;
  latestVersionNumber: number;
  currentVersionId: string | null;
  draftVersionId: string | null;
  version: number;
  totalQuestions: number;
  totalScore: number;
  timeLimitMinutes: number | null;
}

export interface QuestionSetVersionSummary {
  id: string;
  versionNumber: number;
  status: QuestionSetStatus;
  totalScore: number;
  totalQuestions: number;
  timeLimitMinutes: number | null;
  passingScore: number | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface QuestionSetVersionDetail extends AuditFields {
  id: string;
  questionSetId: string;
  versionNumber: number;
  status: QuestionSetStatus;
  totalScore: number;
  totalQuestions: number;
  timeLimitMinutes: number | null;
  passingScore: number | null;
  navigationMode: NavigationMode;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowResume: boolean;
  instructions: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  /** PUBLISHED versions are immutable; the UI must offer "create new version" instead of edit. */
  isEditable: boolean;
  questions: Array<{
    id: string;
    questionId: string;
    questionCode: string;
    questionText: string;
    questionType: QuestionType;
    displayOrder: number;
    points: number;
    timerSecondsOverride: number | null;
    isMandatory: boolean;
    sectionName: string | null;
    version: number;
  }>;
}

// ---------------------------------------------------------------------------
// Interview - candidate facing
// ---------------------------------------------------------------------------

/** Returned by the public interview endpoints. Contains no correctness data. */
export interface CandidateQuestionView {
  id: string;
  displayOrder: number;
  questionText: string;
  questionHtml: string | null;
  questionType: QuestionType;
  points: number;
  timerSeconds: number | null;
  maxVideoSeconds: number | null;
  maxAnswerCharacters: number | null;
  isMandatory: boolean;
  sectionName: string | null;
  options: Array<{ label: string; text: string; displayOrder: number }>;
  answer: {
    status: AnswerStatus;
    descriptiveAnswer: string | null;
    selectedOptionLabels: string[];
    hasVideo: boolean;
    timeSpentSeconds: number;
    autoSavedAt: string | null;
  };
}

export interface CandidateInterviewSession {
  interviewId: string;
  interviewReferenceNumber: string;
  companyName: string;
  companyLogoUrl: string | null;
  jobTitle: string;
  candidateFirstName: string;
  status: InterviewStatus;
  navigationMode: NavigationMode;
  allowResume: boolean;
  instructions: string | null;
  totalQuestions: number;
  answeredQuestions: number;
  timeLimitMinutes: number | null;
  /** Authoritative server deadline. Client timers are advisory. */
  serverDeadlineAt: string | null;
  serverTimeAt: string;
  autoSaveIntervalSeconds: number;
  requiresConsent: boolean;
  currentQuestionIndex: number;
}

export interface SubmitInterviewResult {
  interviewId: string;
  interviewReferenceNumber: string;
  submittedAt: string;
  answeredQuestions: number;
  totalQuestions: number;
}

/** What a candidate may see about their own progress. Never a score. */
export interface CandidateInterviewStatusView {
  interviewReferenceNumber: string;
  jobTitle: string;
  companyName: string;
  status: InterviewStatus;
  submittedAt: string | null;
  expiresAt: string;
  statusLabel: string;
  statusMessage: string;
}

// ---------------------------------------------------------------------------
// Interview - reviewer facing
// ---------------------------------------------------------------------------

export interface ReviewerQuestionView {
  id: string;
  displayOrder: number;
  questionText: string;
  questionType: QuestionType;
  ratingType: RatingType;
  points: number;
  timerSeconds: number | null;
  correctOptionLabels: string[];
  modelAnswer: string | null;
  reviewerExplanation: string | null;
  options: Array<{ label: string; text: string; displayOrder: number }>;
  answer: {
    status: AnswerStatus;
    descriptiveAnswer: string | null;
    selectedOptionLabels: string[];
    autoScore: number | null;
    isAutoCorrect: boolean | null;
    timeSpentSeconds: number;
    timerExpired: boolean;
    submittedAt: string | null;
    video: {
      fileAssetId: string;
      durationSeconds: number | null;
      processingStatus: string;
      playbackUrl: string | null;
    } | null;
  };
  myEvaluation: {
    isCorrect: boolean | null;
    ratingValue: number | null;
    awardedScore: number | null;
    comments: string | null;
  } | null;
}

export interface InterviewSummary {
  id: string;
  interviewReferenceNumber: string;
  candidateId: string;
  candidateName: string;
  jobRequirementId: string;
  jobTitle: string;
  interviewRound: number;
  interviewType: InterviewType;
  interviewStatus: InterviewStatus;
  invitedAt: string | null;
  startedAt: string | null;
  submittedAt: string | null;
  expiresAt: string;
  totalPossibleScore: number;
  finalScore: number | null;
  scorePercentage: number | null;
  evaluationCount: number;
  hasPendingEvaluation: boolean;
}

export interface InterviewReviewDetail extends InterviewSummary {
  questionSetName: string;
  questionSetVersionNumber: number;
  autoScoredTotal: number | null;
  manualScoredTotal: number | null;
  timeLimitMinutes: number | null;
  questions: ReviewerQuestionView[];
  evaluations: EvaluationSummary[];
  events: Array<{
    eventType: string;
    eventSeverity: string;
    occurredAt: string;
    detail: Record<string, unknown>;
  }>;
}

export interface InterviewInvitationResult {
  interviewId: string;
  interviewReferenceNumber: string;
  expiresAt: string;
  sentTo: string;
  /** The raw link is returned ONCE at creation so the recruiter can copy it. It is never persisted or logged. */
  interviewUrl: string;
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

export interface EvaluationSummary {
  id: string;
  evaluatorUserId: string;
  evaluatorName: string;
  evaluationStatus: EvaluationStatus;
  technicalRating: number | null;
  communicationRating: number | null;
  problemSolvingRating: number | null;
  culturalFitRating: number | null;
  overallRating: number | null;
  recommendation: Recommendation | null;
  recommendFurtherInterview: boolean;
  submittedAt: string | null;
}

export interface EvaluationDetail extends EvaluationSummary, AuditFields {
  interviewId: string;
  candidateJobApplicationId: string;
  manualScoreTotal: number | null;
  strengths: string | null;
  weaknesses: string | null;
  finalComments: string | null;
  /** Absent unless the per-job salary check passed. */
  salaryRecommendation?: {
    recommendedSalary: number | null;
    currencyCode: string | null;
    comment: string | null;
  };
  questionEvaluations: Array<{
    id: string;
    interviewQuestionId: string;
    ratingType: RatingType;
    isCorrect: boolean | null;
    ratingValue: number | null;
    awardedScore: number | null;
    comments: string | null;
  }>;
}

export interface HiringDecisionEntry {
  id: string;
  decision: HiringDecision;
  decisionStage: DecisionStage;
  decidedBy: string;
  decidedByName: string;
  decidedAt: string;
  decisionComment: string;
  supersedesDecisionId: string | null;
  isCurrent: boolean;
}

// ---------------------------------------------------------------------------
// Offers
// ---------------------------------------------------------------------------

export interface OfferSummary {
  id: string;
  offerReferenceNumber: string;
  candidateId: string;
  candidateName: string;
  jobTitle: string;
  designation: string;
  offerStatus: OfferStatus;
  onboardingStatus: OnboardingStatus;
  proposedJoiningDate: string | null;
  confirmedJoiningDate: string | null;
  offerValidUntil: string | null;
  sentAt: string | null;
  respondedAt: string | null;
  /** Absent unless the caller may view salary for this job. */
  compensation?: {
    annualCtc: number;
    currencyCode: string;
  };
}

export interface OfferDetail extends OfferSummary, AuditFields {
  candidateJobApplicationId: string;
  jobRequirementId: string;
  offerLetterTemplateId: string | null;
  department: string | null;
  workMode: string | null;
  workLocation: string | null;
  probationMonths: number | null;
  renderedSubject: string | null;
  renderedBody: string | null;
  pdfFileAssetId: string | null;
  preparedBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  sentBy: string | null;
  responseNote: string | null;
  withdrawalReason: string | null;
  compensationBreakdown?: {
    fixedComponent: number | null;
    variableComponent: number | null;
    joiningBonus: number | null;
    salaryBreakdown: Record<string, number>;
  };
  statusHistory: Array<{
    previousStatus: string | null;
    newStatus: string;
    reason: string | null;
    note: string | null;
    changedByName: string | null;
    changedAt: string;
  }>;
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export interface PresignedUploadResponse {
  fileAssetId: string;
  uploadUrl: string;
  method: 'PUT' | 'POST';
  headers: Record<string, string>;
  /** Fields for a presigned POST form; empty for PUT. */
  fields: Record<string, string>;
  expiresAt: string;
  maxSizeBytes: number;
}

export interface PresignedDownloadResponse {
  fileAssetId: string;
  downloadUrl: string;
  fileName: string;
  contentType: string;
  sizeBytes: number | null;
  expiresAt: string;
}
