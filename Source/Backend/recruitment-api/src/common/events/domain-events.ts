/**
 * Cross-module communication contracts.
 *
 * Modules never import another module's services or repositories. They either
 * call a deliberate public application interface, or - for anything that is a
 * side effect rather than part of the caller's invariant - they publish one of
 * these events.
 *
 * Two delivery paths, chosen per event:
 *   IN-PROCESS  emitted after commit through @nestjs/event-emitter. Used for
 *               cheap, idempotent reactions inside the monolith.
 *   OUTBOX      written to rms.outbox_events in the SAME transaction as the
 *               business change. Used for anything that must not be lost:
 *               email, billing sync, and every event that will cross a service
 *               boundary once a module is extracted.
 *
 * Payloads carry identifiers, not entities, so a consumer re-reads under its
 * own authorization rather than inheriting the producer's. No payload may
 * contain salary figures, answer keys or raw interview tokens.
 */

export const DOMAIN_EVENTS = {
  COMPANY_CREATED: 'company.created',
  COMPANY_LOGIN_DISABLED: 'company.login_disabled',
  COMPANY_LOGIN_ENABLED: 'company.login_enabled',
  COMPANY_SOFT_DELETED: 'company.soft_deleted',

  USER_INVITED: 'user.invited',
  USER_DISABLED: 'user.disabled',
  USER_ENABLED: 'user.enabled',
  USER_ROLES_CHANGED: 'user.roles_changed',
  USER_EMAIL_CHANGED: 'user.email_changed',
  USER_PASSWORD_RESET_REQUESTED: 'user.password_reset_requested',

  JOB_PUBLISHED: 'job.published',
  JOB_CLOSED: 'job.closed',

  CANDIDATE_CREATED: 'candidate.created',
  CANDIDATE_APPLIED_TO_JOB: 'candidate.applied_to_job',
  CANDIDATE_STATUS_CHANGED: 'candidate.status_changed',

  INTERVIEW_INVITED: 'interview.invited',
  INTERVIEW_REMINDER_DUE: 'interview.reminder_due',
  INTERVIEW_STARTED: 'interview.started',
  INTERVIEW_SUBMITTED: 'interview.submitted',
  INTERVIEW_EXPIRED: 'interview.expired',
  INTERVIEW_REVOKED: 'interview.revoked',

  EVALUATION_SUBMITTED: 'evaluation.submitted',
  HIRING_DECISION_RECORDED: 'hiring_decision.recorded',

  OFFER_SENT: 'offer.sent',
  OFFER_RESPONDED: 'offer.responded',

  SUBSCRIPTION_CHANGED: 'subscription.changed',
  ENTITLEMENT_THRESHOLD_REACHED: 'entitlement.threshold_reached',

  FILE_UPLOAD_CONFIRMED: 'file.upload_confirmed',
} as const;

export type DomainEventType = (typeof DOMAIN_EVENTS)[keyof typeof DOMAIN_EVENTS];

export interface DomainEventEnvelope<TPayload = Record<string, unknown>> {
  eventType: DomainEventType;
  eventVersion: number;
  tenantId: string;
  aggregateType: string;
  aggregateId: string;
  payload: TPayload;
  correlationId: string;
  occurredAt: Date;
}

/** Payload shapes. Identifiers only. */

export interface CompanyCreatedPayload {
  companyId: string;
  companyCode: string;
  createdByUserId: string | null;
}

export interface UserInvitedPayload {
  userId: string;
  roleCodes: string[];
  invitedByUserId: string | null;
  isCompanyAdmin: boolean;
}

export interface CandidateAppliedPayload {
  candidateId: string;
  jobRequirementId: string;
  candidateJobApplicationId: string;
  attemptNumber: number;
}

export interface InterviewInvitedPayload {
  interviewId: string;
  candidateId: string;
  candidateJobApplicationId: string;
  jobRequirementId: string;
  expiresAt: string;
  /** Resolved by the notification worker, never carried here. */
  includesVideoQuestions: boolean;
}

export interface InterviewSubmittedPayload {
  interviewId: string;
  candidateJobApplicationId: string;
  submittedAt: string;
  answeredQuestions: number;
  totalQuestions: number;
}

export interface EvaluationSubmittedPayload {
  evaluationId: string;
  interviewId: string;
  evaluatorUserId: string;
  recommendation: string;
}

export interface HiringDecisionPayload {
  hiringDecisionId: string;
  candidateJobApplicationId: string;
  decision: string;
  decisionStage: string;
  decidedByUserId: string;
}

export interface OfferSentPayload {
  offerLetterId: string;
  candidateId: string;
  candidateJobApplicationId: string;
  sentByUserId: string;
}

export interface SubscriptionChangedPayload {
  subscriptionId: string;
  previousStatus: string | null;
  newStatus: string;
  planCode: string;
  source: 'MANUAL' | 'STRIPE';
}
