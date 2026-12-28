/**
 * Closed vocabularies shared by the API and every client.
 *
 * Each constant here mirrors a CHECK constraint in
 * Release/Initial/Database Scripts/01_DatabaseCreation/005_create_constraints.sql
 * and the matching rows in 005_insert_lookup_entries.sql. The three must change
 * together in a single release; `test/integration/lookup-parity.spec.ts` asserts
 * it by comparing these arrays with the database.
 */

export const ROLE_CODES = [
  'SUPER_ADMIN',
  'COMPANY_ADMIN',
  'RECRUITER',
  'INTERVIEW_PANEL',
  'HR',
  'CANDIDATE',
] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export const TENANT_TYPES = ['PLATFORM', 'CUSTOMER'] as const;
export type TenantType = (typeof TENANT_TYPES)[number];

export const TENANT_STATUSES = ['PENDING', 'ACTIVE', 'SUSPENDED', 'CANCELLED'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export const COMPANY_STATUSES = ['ACTIVE', 'SUSPENDED', 'CLOSED'] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const USER_TYPES = ['EMPLOYEE', 'CANDIDATE', 'SERVICE'] as const;
export type UserType = (typeof USER_TYPES)[number];

export const USER_STATUSES = ['INVITED', 'ACTIVE', 'DISABLED', 'LOCKED', 'ARCHIVED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const MEMBERSHIP_STATUSES = ['ACTIVE', 'SUSPENDED', 'REVOKED'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const SUBSCRIPTION_STATUSES = [
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'GRACE',
  'SUSPENDED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Statuses that still grant access to the product. */
export const ENTITLED_SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] = [
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'GRACE',
];

export const SUBSCRIPTION_SOURCES = ['MANUAL', 'STRIPE'] as const;
export type SubscriptionSource = (typeof SUBSCRIPTION_SOURCES)[number];

export const PLAN_CODES = ['TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const FEATURE_VALUE_TYPES = ['BOOLEAN', 'INTEGER', 'STRING'] as const;
export type FeatureValueType = (typeof FEATURE_VALUE_TYPES)[number];

export const WORK_MODES = ['OFFICE', 'REMOTE', 'HYBRID'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const EMPLOYMENT_TYPES = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'INTERNSHIP',
  'TEMPORARY',
] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const JOB_STATUSES = [
  'DRAFT',
  'OPEN',
  'ON_HOLD',
  'CLOSED',
  'CANCELLED',
  'FILLED',
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const SALARY_PERIODS = ['ANNUAL', 'MONTHLY', 'HOURLY'] as const;
export type SalaryPeriod = (typeof SALARY_PERIODS)[number];

export const CANDIDATE_STATUSES = [
  'NEW',
  'SCREENING',
  'ACTIVE',
  'ON_HOLD',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
  'BLACKLISTED',
] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUSES)[number];

export const APPLICATION_STATUSES = [
  'APPLIED',
  'SCREENING',
  'SHORTLISTED',
  'ASSESSMENT_SENT',
  'ASSESSMENT_IN_PROGRESS',
  'ASSESSMENT_COMPLETED',
  'UNDER_REVIEW',
  'INTERVIEW_SCHEDULED',
  'SELECTED',
  'OFFER_SENT',
  'OFFER_ACCEPTED',
  'OFFER_DECLINED',
  'HIRED',
  'REJECTED',
  'WITHDRAWN',
  'ON_HOLD',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Statuses that close an application and therefore release the open-application unique index. */
export const CLOSED_APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'REJECTED',
  'WITHDRAWN',
  'HIRED',
  'OFFER_DECLINED',
];

export const APPLICATION_STAGES = [
  'SCREENING',
  'ASSESSMENT',
  'TECHNICAL_REVIEW',
  'PANEL_INTERVIEW',
  'HR_REVIEW',
  'OFFER',
  'ONBOARDING',
  'CLOSED',
] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export const QUESTION_TYPES = [
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
  'DESCRIPTIVE',
  'VIDEO_RECORDING',
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

/** Only these two types can ever be scored without a human reviewer. */
export const AUTO_SCORABLE_QUESTION_TYPES: readonly QuestionType[] = [
  'SINGLE_CHOICE',
  'MULTIPLE_CHOICE',
];

export const RATING_TYPES = ['CORRECT_INCORRECT', 'ONE_TO_FIVE'] as const;
export type RatingType = (typeof RATING_TYPES)[number];

export const RATING_SCALE_MIN = 1;
export const RATING_SCALE_MAX = 5;

export const DIFFICULTY_LEVELS = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'] as const;
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

export const PROFICIENCY_LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'] as const;
export type ProficiencyLevel = (typeof PROFICIENCY_LEVELS)[number];

export const QUESTION_SET_STATUSES = ['DRAFT', 'PUBLISHED', 'RETIRED'] as const;
export type QuestionSetStatus = (typeof QUESTION_SET_STATUSES)[number];

export const NAVIGATION_MODES = ['ONE_AT_A_TIME', 'FREE_NAVIGATION', 'SECTION_WISE'] as const;
export type NavigationMode = (typeof NAVIGATION_MODES)[number];

export const INTERVIEW_STATUSES = [
  'NOT_STARTED',
  'INVITED',
  'IN_PROGRESS',
  'SUBMITTED',
  'EVALUATED',
  'EXPIRED',
  'REVOKED',
  'CANCELLED',
] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const INTERVIEW_TYPES = [
  'ONLINE_ASSESSMENT',
  'VIDEO_INTERVIEW',
  'PANEL_INTERVIEW',
  'HR_INTERVIEW',
] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];

export const INTERVIEW_SESSION_STATUSES = [
  'ACTIVE',
  'PAUSED',
  'COMPLETED',
  'EXPIRED',
  'ABANDONED',
  'TERMINATED',
] as const;
export type InterviewSessionStatus = (typeof INTERVIEW_SESSION_STATUSES)[number];

export const ANSWER_STATUSES = [
  'NOT_ANSWERED',
  'DRAFT',
  'ANSWERED',
  'SKIPPED',
  'TIMED_OUT',
] as const;
export type AnswerStatus = (typeof ANSWER_STATUSES)[number];

export const EVALUATION_STATUSES = ['IN_PROGRESS', 'SUBMITTED', 'WITHDRAWN'] as const;
export type EvaluationStatus = (typeof EVALUATION_STATUSES)[number];

export const RECOMMENDATIONS = [
  'STRONG_HIRE',
  'HIRE',
  'NO_HIRE',
  'STRONG_NO_HIRE',
  'ON_HOLD',
] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const HIRING_DECISIONS = ['APPROVED', 'REJECTED', 'ON_HOLD', 'FURTHER_INTERVIEW'] as const;
export type HiringDecision = (typeof HIRING_DECISIONS)[number];

export const DECISION_STAGES = ['SCREENING', 'TECHNICAL', 'PANEL', 'HR', 'FINAL'] as const;
export type DecisionStage = (typeof DECISION_STAGES)[number];

export const OFFER_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'VIEWED',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'WITHDRAWN',
] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const ONBOARDING_STATUSES = [
  'NOT_STARTED',
  'DOCUMENTS_PENDING',
  'IN_PROGRESS',
  'COMPLETED',
  'ABANDONED',
] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

export const FILE_ASSET_CATEGORIES = [
  'COMPANY_LOGO',
  'USER_AVATAR',
  'RESUME',
  'CANDIDATE_DOCUMENT',
  'VIDEO_ANSWER',
  'OFFER_LETTER',
  'EXPORT',
  'OTHER',
] as const;
export type FileAssetCategory = (typeof FILE_ASSET_CATEGORIES)[number];

export const UPLOAD_STATUSES = [
  'PENDING',
  'UPLOADED',
  'CONFIRMED',
  'FAILED',
  'QUARANTINED',
  'DELETED',
] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];

export const SCAN_STATUSES = [
  'NOT_SCANNED',
  'PENDING',
  'CLEAN',
  'INFECTED',
  'SCAN_FAILED',
  'SKIPPED',
] as const;
export type ScanStatus = (typeof SCAN_STATUSES)[number];

export const DOCUMENT_TYPES = [
  'RESUME',
  'COVER_LETTER',
  'CERTIFICATE',
  'ID_PROOF',
  'PAYSLIP',
  'OFFER_LETTER',
  'OTHER',
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const LOOKUP_LIST_CODES = [
  'TECHNOLOGY',
  'EXPERIENCE_LEVEL',
  'NOTICE_PERIOD',
  'QUESTION_TYPE',
  'RATING_TYPE',
  'DIFFICULTY_LEVEL',
  'PROFICIENCY_LEVEL',
  'CANDIDATE_STATUS',
  'APPLICATION_STATUS',
  'APPLICATION_STAGE',
  'JOB_TYPE',
  'WORK_MODE',
  'JOB_STATUS',
  'INTERVIEW_STATUS',
  'OFFER_STATUS',
  'ONBOARDING_STATUS',
  'SUBSCRIPTION_STATUS',
  'CANDIDATE_SOURCE',
  'DOCUMENT_TYPE',
  'CURRENCY',
] as const;
export type LookupListCode = (typeof LOOKUP_LIST_CODES)[number];

export const NOTIFICATION_TEMPLATE_CODES = [
  'COMPANY_ADMIN_INVITATION',
  'USER_INVITATION',
  'ACCOUNT_DISABLED',
  'PASSWORD_RESET_INITIATED',
  'CANDIDATE_INTERVIEW_INVITATION',
  'INTERVIEW_REMINDER',
  'INTERVIEW_SUBMITTED',
  'CANDIDATE_SELECTION_STATUS',
  'OFFER_LETTER_NOTIFICATION',
  'OFFER_STATUS_CHANGED',
  'SUBSCRIPTION_LIMIT_WARNING',
  'SUBSCRIPTION_STATUS_CHANGED',
] as const;
export type NotificationTemplateCode = (typeof NOTIFICATION_TEMPLATE_CODES)[number];
