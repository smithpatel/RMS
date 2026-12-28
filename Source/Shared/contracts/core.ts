import type {
  ApplicationStage,
  ApplicationStatus,
  CandidateStatus,
  CompanyStatus,
  EmploymentType,
  JobStatus,
  MembershipStatus,
  RoleCode,
  SalaryPeriod,
  SubscriptionStatus,
  TenantStatus,
  UserStatus,
  UserType,
  WorkMode,
} from "../types/enums.js";

/**
 * Response contracts.
 *
 * Two rules hold across every shape in this file:
 *   1. Salary is OPTIONAL and is omitted by the server when the caller fails the
 *      per-job check in rms.job_salary_permissions. It is never sent as null or
 *      zero - the key is simply absent, so a client cannot infer a value.
 *   2. Nothing here can carry an answer key. Correct options live only in the
 *      reviewer-side contracts in assessment.ts.
 */

export interface AuditFields {
  createdAt: string;
  createdBy: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
  /** Optimistic concurrency token. Send it back on update; a mismatch yields 409. */
  version: number;
}

export interface SalaryRange {
  minSalary: number | null;
  maxSalary: number | null;
  currencyCode: string | null;
  period: SalaryPeriod;
}

export interface SalaryAccess {
  canView: boolean;
  canUpdate: boolean;
}

// ---------------------------------------------------------------------------
// Tenancy
// ---------------------------------------------------------------------------

export interface CompanySummary {
  id: string;
  tenantId: string;
  companyCode: string;
  displayName: string;
  legalName: string;
  status: CompanyStatus;
  logoUrl: string | null;
  city: string | null;
  countryCode: string | null;
  loginEnabled: boolean;
  planCode: string | null;
  subscriptionStatus: SubscriptionStatus | null;
  userCount: number;
  activeJobCount: number;
  candidateCount: number;
}

export interface CompanyDetail extends CompanySummary, AuditFields {
  tenantCode: string;
  tenantStatus: TenantStatus;
  registrationNumber: string | null;
  taxIdentifier: string | null;
  industry: string | null;
  websiteUrl: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  stateProvince: string | null;
  postalCode: string | null;
  primaryContactName: string | null;
  primaryContactEmail: string | null;
  primaryContactPhone: string | null;
  billingContactEmail: string | null;
  defaultCurrencyCode: string;
  defaultTimezone: string;
  onboardedAt: string | null;
}

export interface CompanySettings extends AuditFields {
  id: string;
  companyId: string;
  interviewLinkTtlHours: number;
  allowInterviewResume: boolean;
  interviewNavigationMode: string;
  requireCandidateConsent: boolean;
  autoSaveIntervalSeconds: number;
  defaultRatingType: string;
  recruiterCanViewSalaryDefault: boolean;
  panelCanViewSalaryDefault: boolean;
  hrCanViewSalaryDefault: boolean;
  candidateDataRetentionDays: number;
  videoRetentionDays: number;
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export interface UserSummary {
  id: string;
  email: string;
  employeeId: string | null;
  firstName: string;
  lastName: string;
  displayName: string;
  jobTitle: string | null;
  department: string | null;
  userType: UserType;
  status: UserStatus;
  isEnabled: boolean;
  emailVerified: boolean;
  roles: RoleCode[];
  lastLoginAt: string | null;
  avatarUrl: string | null;
}

export interface UserDetail extends UserSummary, AuditFields {
  middleName: string | null;
  mobileNumber: string | null;
  locale: string;
  timezone: string | null;
  membershipStatus: MembershipStatus;
  invitedAt: string | null;
  activatedAt: string | null;
  /** True once a Cognito identity exists; until then the user cannot sign in. */
  hasIdentity: boolean;
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------

export interface JobAssignment {
  userId: string;
  displayName: string;
  email: string;
  isPrimary: boolean;
  panelRound?: number;
}

export interface JobSalaryPermissions {
  panelCanViewSalary: boolean;
  panelCanUpdateSalary: boolean;
  hrCanViewSalary: boolean;
  hrCanUpdateSalary: boolean;
  recruiterCanViewSalary: boolean;
  recruiterCanUpdateSalary: boolean;
}

export interface JobSummary {
  id: string;
  jobReferenceNumber: string;
  jobTitle: string;
  department: string | null;
  technology: string | null;
  employmentType: EmploymentType;
  workMode: WorkMode;
  jobStatus: JobStatus;
  minExperienceYears: number;
  maxExperienceYears: number | null;
  locationCity: string | null;
  numberOfPositions: number;
  positionsFilled: number;
  applicationCount: number;
  openingDate: string | null;
  closingDate: string | null;
  recruiters?: JobAssignment[];
  /** Absent when the caller may not see salary for this job. */
  salary?: SalaryRange;
  salaryAccess: SalaryAccess;
}

export interface JobDetail extends JobSummary, AuditFields {
  description: string;
  responsibilities: string | null;
  qualifications: string | null;
  requiredSkills: Array<{
    id: string;
    skillName: string;
    isMandatory: boolean;
    minYears: number | null;
    weight: number;
  }>;
  locationState: string | null;
  locationCountryCode: string | null;
  recruiters: JobAssignment[];
  interviewPanels: JobAssignment[];
  hrUsers: JobAssignment[];
  hiringManager: JobAssignment | null;
  salaryPermissions: JobSalaryPermissions;
  defaultQuestionSetVersionId: string | null;
  publishedAt: string | null;
  closedAt: string | null;
}

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------

export interface CandidateSummary {
  id: string;
  candidateReferenceNumber: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  currentCompany: string | null;
  currentPosition: string | null;
  totalExperienceYears: number;
  relevantExperienceYears: number;
  noticePeriodDays: number | null;
  readyToRelocate: boolean;
  candidateStatus: CandidateStatus;
  primarySkills: string[];
  ownerUserId: string | null;
  hasResume: boolean;
  applicationCount: number;
  hasOpenApplications: boolean;
  latestEvaluationOverallRating: number | null;
  latestEvaluationRecommendation: string | null;
  /** Absent unless the caller holds salary.view and passes the per-job check. */
  compensation?: {
    currentCtc: number | null;
    expectedCtc: number | null;
    currencyCode: string | null;
  };
}

export interface CandidateDetail extends CandidateSummary, AuditFields {
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string | null;
  bloodGroup: string | null;
  address: string | null;
  alternateEmail: string | null;
  mobileCountryCode: string | null;
  employeeId: string | null;
  laptopSerialNumber: string | null;
  emergencyContactName: string | null;
  emergencyContactRelationship: string | null;
  emergencyContactNumber: string | null;
  bankAccountHolderName: string | null;
  bankName: string | null;
  bankBranchName: string | null;
  bankAccountNumber: string | null;
  bankIfscCode: string | null;
  employeeSignature: string | null;
  employeeDeclarationDate: string | null;
  employeeInformationConfirmed: boolean;
  preferredLocations: string[];
  highestQualification: string | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  source: string | null;
  sourceDetails: string | null;
  lastWorkingDate: string | null;
  recruiterNotes: string | null;
  consentGiven: boolean;
  consentGivenAt: string | null;
  skills: Array<{
    id: string;
    skillName: string;
    experienceYears: number | null;
    proficiencyLevel: string | null;
    isPrimary: boolean;
  }>;
  documents: Array<{
    id: string;
    documentType: string;
    title: string | null;
    fileName: string;
    sizeBytes: number | null;
    uploadedAt: string;
    isCurrent: boolean;
  }>;
}

export interface CandidateApplicationSummary {
  id: string;
  applicationReferenceNumber: string;
  candidateId: string;
  candidateName: string;
  jobRequirementId: string;
  jobTitle: string;
  jobReferenceNumber: string;
  applicationStatus: ApplicationStatus;
  currentStage: ApplicationStage;
  attemptNumber: number;
  appliedAt: string;
  assignedRecruiterUserId: string | null;
  assignedHrUserId: string | null;
  recruiterNotes: string | null;
  version: number;
  latestInterviewId: string | null;
  latestInterviewStatus: string | null;
  latestScorePercentage: number | null;
  latestEvaluationOverallRating: number | null;
  latestEvaluationRecommendation: string | null;
}

export interface CandidateStatusHistoryEntry {
  id: string;
  previousStatus: string | null;
  newStatus: string;
  previousStage: string | null;
  newStage: string | null;
  reason: string | null;
  comments: string | null;
  changedBy: string | null;
  changedByName: string | null;
  changedAt: string;
}
