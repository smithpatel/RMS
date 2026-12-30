import type { CandidateRow, RoleRow } from "./types";

type CandidateSummary = {
  id: string;
  candidateReferenceNumber: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  currentPosition: string | null;
  candidateStatus: string;
  applicationCount: number;
  hasOpenApplications: boolean;
  primarySkills: string[];
  latestEvaluationOverallRating: number | null;
  latestEvaluationRecommendation: string | null;
};

type CandidatesResponse = {
  items: CandidateSummary[];
  meta: { totalItems: number };
};

export type CandidateReviewApplication = {
  id: string;
  candidateName: string;
  jobTitle: string;
  applicationStatus: string;
  currentStage: string;
  recruiterNotes: string | null;
  version: number;
  latestInterviewId: string | null;
  latestInterviewStatus: string | null;
  latestEvaluationOverallRating: number | null;
  latestEvaluationRecommendation: string | null;
};

export type QuestionSetSummary = {
  id: string;
  setCode: string;
  name: string;
  description: string | null;
  status: string;
  latestVersionNumber: number;
  currentVersionId: string | null;
  draftVersionId: string | null;
  version: number;
  totalQuestions: number;
  totalScore: number;
  timeLimitMinutes: number | null;
};

export type InterviewListItem = {
  id: string;
  candidateName: string;
  jobTitle: string;
  interviewReferenceNumber: string;
  interviewStatus: string;
  interviewType: string;
  scheduledStartAt: string | null;
  scheduledEndAt: string | null;
  invitedAt: string | null;
  evaluation: {
    recommendation: string;
    overallRating: number | null;
  } | null;
};

export type EvaluationReview = {
  interviewId: string;
  candidateName: string;
  jobTitle: string;
  interviewStatus: string;
  evaluation: {
    id: string;
    technicalRating: number | null;
    communicationRating: number | null;
    problemSolvingRating: number | null;
    culturalFitRating: number | null;
    overallRating: number | null;
    recommendation: string | null;
    recommendFurtherInterview: boolean;
    strengths: string | null;
    weaknesses: string | null;
    finalComments: string | null;
    questionEvaluations: Array<{
      interviewAnswerId: string;
      ratingType: string;
      isCorrect: boolean | null;
      ratingValue: number | null;
      comments: string | null;
    }>;
  } | null;
  questions: Array<{
    id: string;
    displayOrder: number;
    prompt: string;
    type: string;
    options: unknown;
    answerId: string | null;
    answerStatus: string;
    answer: string | null;
    selectedOptions: string[];
    timeSpentSeconds: number;
    videoResponse: {
      fileAssetId: string;
      durationSeconds: number | null;
      processingStatus: string;
      transcript: string | null;
    } | null;
  }>;
};

export type OfferListItem = {
  id: string;
  offerReferenceNumber: string;
  candidateName: string;
  jobTitle: string;
  offerStatus: string;
  annualCtc: number;
  currencyCode: string;
  proposedJoiningDate: string | null;
  offerValidUntil: string | null;
};

export type OfferDetail = OfferListItem & {
  candidateJobApplicationId: string;
  designation: string;
  department: string | null;
  workMode: string | null;
  workLocation: string | null;
  probationMonths: number | null;
  renderedSubject: string | null;
  renderedBody: string | null;
  pdfFileAssetId: string | null;
  approvedAt: string | null;
  responseNote: string | null;
};

export type OfferLetterTemplate = {
  id: string;
  template_code: string;
  name: string;
  description: string | null;
  subject_template: string;
  body_template: string;
  is_default: boolean;
  is_active: boolean;
  version: number;
};

export type CandidateInterviewData = {
  session: {
    interviewId: string;
    interviewReferenceNumber: string;
    companyName: string;
    jobTitle: string;
    candidateFirstName: string;
    status: string;
    navigationMode: string;
    allowResume: boolean;
    instructions: string | null;
    totalQuestions: number;
    answeredQuestions: number;
    timeLimitMinutes: number | null;
    serverDeadlineAt: string | null;
    currentQuestionIndex: number;
    requiresConsent: boolean;
  };
  questions: Array<{
    id: string;
    displayOrder: number;
    questionText: string;
    questionType: string;
    timerSeconds: number | null;
    maxAnswerCharacters: number | null;
    options: Array<{ label: string; text: string; displayOrder: number }>;
    answer: {
      status: string;
      descriptiveAnswer: string | null;
      selectedOptionLabels: string[];
      timeSpentSeconds: number;
    };
  }>;
};

export type QuestionTypeCode =
  "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "DESCRIPTIVE" | "VIDEO_RECORDING";

export type QuestionBankSummary = {
  id: string;
  questionCode: string;
  questionText: string;
  questionType: QuestionTypeCode;
  maxScore: number;
  timerSeconds: number | null;
  isActive: boolean;
  usedInSetCount: number;
  questionVersion: number;
};

export type QuestionBankDetail = QuestionBankSummary & {
  technologyEntryId: string | null;
  questionHtml: string | null;
  maxVideoSeconds: number | null;
  maxAnswerCharacters: number | null;
  options: Array<{
    id: string;
    optionLabel: string;
    optionText: string;
    displayOrder: number;
  }>;
  correctOptionLabels: string[];
  reviewerExplanation: string | null;
  modelAnswer: string | null;
  difficultyLevel: "EASY" | "MEDIUM" | "HARD" | "EXPERT";
  ratingType: "CORRECT_INCORRECT" | "ONE_TO_FIVE";
  autoScored: boolean;
  category: string | null;
  tags: string[];
  version: number;
};

export type QuestionSetVersionSummary = {
  id: string;
  versionNumber: number;
  status: string;
  totalScore: number;
  totalQuestions: number;
  timeLimitMinutes: number | null;
  passingScore: number | null;
  publishedAt: string | null;
  createdAt: string;
};

export type QuestionSetVersion = {
  id: string;
  questionSetId: string;
  versionNumber: number;
  status: string;
  totalScore: number;
  totalQuestions: number;
  timeLimitMinutes: number | null;
  passingScore: number | null;
  navigationMode: "ONE_AT_A_TIME" | "FREE_NAVIGATION" | "SECTION_WISE";
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowResume: boolean;
  instructions: string | null;
  publishedAt: string | null;
  isEditable: boolean;
  version: number;
  questions: Array<{
    id: string;
    questionId: string;
    questionCode: string;
    questionText: string;
    questionType: QuestionTypeCode;
    displayOrder: number;
    points: number;
    timerSecondsOverride: number | null;
    isMandatory: boolean;
    sectionName: string | null;
    version: number;
  }>;
};

export type UpdateQuestionSetVersionInput = {
  version: number;
  timeLimitMinutes: number | null;
  passingScore: number | null;
  navigationMode: "ONE_AT_A_TIME" | "FREE_NAVIGATION" | "SECTION_WISE";
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  allowResume: boolean;
  instructions: string | null;
};

export type CreateQuestionInput = {
  questionCode: string;
  questionText: string;
  questionType: QuestionTypeCode;
  difficultyLevel: "EASY" | "MEDIUM" | "HARD" | "EXPERT";
  ratingType: "CORRECT_INCORRECT" | "ONE_TO_FIVE";
  maxScore: number;
  timerSeconds?: number;
  maxVideoSeconds?: number;
  autoScored?: boolean;
  questionHtml?: string;
  category?: string;
  maxAnswerCharacters?: number;
  reviewerExplanation?: string;
  modelAnswer?: string;
  tags?: string[];
  options?: Array<{
    optionLabel: string;
    optionText: string;
    displayOrder: number;
  }>;
  correctOptionLabels?: string[];
};

export type UpdateQuestionInput = CreateQuestionInput & { version: number };

export type CandidateEditDetails = {
  id: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string;
  mobileNumber: string;
  dateOfBirth: string | null;
  bloodGroup: string | null;
  address: string | null;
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
  totalExperienceYears: number;
  relevantExperienceYears: number;
  consentGiven: boolean;
  currentCompany: string | null;
  currentPosition: string | null;
  recruiterNotes: string | null;
  skills: Array<{ skillName: string }>;
  version: number;
};

type ApiErrorPayload = {
  message?: string | string[];
  details?: Array<{ field?: string; message?: string }>;
  code?: string;
};

export type SessionSummary = {
  tenantId: string | null;
  userId: string | null;
  displayName: string | null;
  roles: string[];
  subscriptionStatus: string;
  planCode: string;
};

export type CompanyBranding = {
  companyId: string;
  displayName: string;
  legalName: string | null;
  industry: string | null;
  websiteUrl: string | null;
  logoFileAssetId: string | null;
  logoUrl: string | null;
};

export type DashboardSummary = {
  generatedAt: string;
  summary: {
    candidates: number;
    openJobs: number;
    interviewsThisWeek: number;
  };
  pipeline: Array<{ status: string; total: number }>;
  interviews: Array<{ status: string; total: number }>;
  offers: Array<{ status: string; total: number }>;
};

type JobSummary = {
  id: string;
  jobReferenceNumber: string;
  jobTitle: string;
  department: string | null;
  workMode: string;
  jobStatus: string;
  locationCity: string | null;
  applicationCount: number;
  openingDate: string | null;
  recruiters?: JobRecruiterAssignment[];
};

type JobsResponse = {
  items: JobSummary[];
  meta: { totalItems: number };
};

export type JobRecruiterAssignment = {
  userId: string;
  displayName: string;
  email: string;
  isPrimary: boolean;
};

export type RecruiterOption = Omit<JobRecruiterAssignment, "isPrimary">;

export type JobEditDetails = CreateJobInput & {
  id: string;
  version: number;
  recruiters: JobRecruiterAssignment[];
};

export type CreateCandidateInput = {
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  mobileNumber: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  address?: string;
  employeeId?: string;
  laptopSerialNumber?: string;
  emergencyContactName?: string;
  emergencyContactRelationship?: string;
  emergencyContactNumber?: string;
  bankAccountHolderName?: string;
  bankName?: string;
  bankBranchName?: string;
  bankAccountNumber?: string;
  bankIfscCode?: string;
  employeeSignature?: string;
  employeeDeclarationDate?: string;
  employeeInformationConfirmed?: boolean;
  totalExperienceYears: number;
  relevantExperienceYears: number;
  consentGiven: boolean;
  currentCompany?: string;
  currentPosition?: string;
  skills?: { skillName: string }[];
};

export type CreateJobInput = {
  jobTitle: string;
  department?: string;
  employmentType: "FULL_TIME" | "PART_TIME" | "CONTRACT" | "TEMPORARY";
  workMode: "OFFICE" | "REMOTE" | "HYBRID";
  minExperienceYears: number;
  maxExperienceYears?: number;
  description: string;
  responsibilities?: string;
  qualifications?: string;
  locationCity?: string;
  locationState?: string;
  locationCountryCode?: string;
  numberOfPositions: number;
  recruiterUserIds?: string[];
};

export type UpdateJobInput = CreateJobInput & { version: number };

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api/v1";

function getApiBaseUrl(): string {
  try {
    const url = new URL(apiBaseUrl);
    if (!["http:", "https:"].includes(url.protocol))
      throw new Error("Unsupported API URL scheme.");
    return url.toString().replace(/\/$/, "");
  } catch {
    throw new Error("VITE_API_BASE_URL must be an absolute http or https URL.");
  }
}

function statusTone(status: string): string {
  if (status === "FINAL_REVIEW" || status === "HIRED") return "green";
  if (status === "INTERVIEWING" || status === "ACTIVE") return "blue";
  if (status === "SCREENING" || status === "SOURCED") return "amber";
  return "plum";
}

function statusLabel(status: string): string {
  return status
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function jobStatusTone(status: string): string {
  if (status === "OPEN") return "green";
  if (status === "DRAFT") return "amber";
  if (status === "CLOSED" || status === "FILLED") return "plum";
  return "blue";
}

async function readApiError(
  response: Response,
  fallback: string,
): Promise<Error> {
  const payload = (await response.json().catch(() => undefined)) as
    ApiErrorPayload | undefined;
  const message = Array.isArray(payload?.message)
    ? payload.message.join(", ")
    : payload?.message;
  const details = payload?.details
    ?.map((detail) =>
      detail.field && detail.message
        ? `${detail.field}: ${detail.message}`
        : detail.message,
    )
    .filter(Boolean)
    .join(" ");

  return new Error([message, details].filter(Boolean).join(" ") || fallback);
}

export async function fetchCandidateRows(
  signal?: AbortSignal,
): Promise<{ rows: CandidateRow[]; totalItems: number }> {
  const response = await fetch(
    `${getApiBaseUrl()}/candidates?page=1&pageSize=50`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );

  if (!response.ok) {
    throw await readApiError(
      response,
      response.status === 401
        ? "Sign in is required to load candidates."
        : `Unable to load candidates (${response.status}).`,
    );
  }

  const payload = (await response.json()) as CandidatesResponse;
  return {
    rows: payload.items.map((candidate) => ({
      id: candidate.id,
      reference: candidate.candidateReferenceNumber,
      name: candidate.fullName,
      email: candidate.email,
      phone: candidate.mobileNumber,
      status: candidate.candidateStatus,
      role: candidate.currentPosition || "Candidate",
      stage:
        candidate.latestEvaluationOverallRating == null
          ? statusLabel(candidate.candidateStatus)
          : `${candidate.latestEvaluationOverallRating}/5 overall`,
      tone: statusTone(candidate.candidateStatus),
      activity: candidate.latestEvaluationRecommendation
        ? `Decision: ${candidate.latestEvaluationRecommendation.replace(/_/g, " ")}`
        : candidate.applicationCount > 0
          ? `${candidate.applicationCount} application${candidate.applicationCount === 1 ? "" : "s"}`
          : "No applications yet",
      time:
        candidate.primarySkills.length > 0
          ? candidate.primarySkills.slice(0, 2).join(" · ")
          : "Profile updated",
      overallRating: candidate.latestEvaluationOverallRating,
      decision: candidate.latestEvaluationRecommendation,
      hasOpenApplications: candidate.hasOpenApplications,
    })),
    totalItems: payload.meta.totalItems,
  };
}

export async function fetchCandidateReview(
  candidateId: string,
): Promise<CandidateReviewApplication[]> {
  const response = await fetch(
    `${getApiBaseUrl()}/candidates/${candidateId}/applications`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load candidate applications (${response.status}).`,
    );
  const payload = (await response.json()) as
    CandidateReviewApplication | CandidateReviewApplication[];
  const applications = Array.isArray(payload) ? payload : [payload];
  return applications.map((application) => ({
    ...application,
    currentStage:
      application.currentStage === "FINAL_REVIEW"
        ? "HR_REVIEW"
        : application.currentStage,
  }));
}

export async function applyCandidateToJob(
  candidateId: string,
  jobRequirementId: string,
): Promise<void> {
  const response = await fetch(
    `${getApiBaseUrl()}/candidates/${candidateId}/applications`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify({ jobRequirementId }),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to assign candidate to job (${response.status}).`,
    );
}

export async function fetchPublishedQuestionSets(
  signal?: AbortSignal,
): Promise<QuestionSetSummary[]> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/sets?page=1&pageSize=50`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load question sets (${response.status}).`,
    );
  const payload = (await response.json()) as { items: QuestionSetSummary[] };
  return payload.items.filter(
    (set) => set.status === "PUBLISHED" && set.currentVersionId,
  );
}

export async function fetchQuestionSetRows(
  signal?: AbortSignal,
): Promise<{ rows: QuestionSetSummary[]; totalItems: number }> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/sets?page=1&pageSize=50`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load question sets (${response.status}).`,
    );
  const payload = (await response.json()) as {
    items: QuestionSetSummary[];
    meta: { totalItems: number };
  };
  return { rows: payload.items, totalItems: payload.meta.totalItems };
}

export async function createQuestionSet(input: {
  name: string;
  description?: string;
}): Promise<QuestionSetSummary> {
  const response = await fetch(`${getApiBaseUrl()}/assessment/sets`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to create question set (${response.status}).`,
    );
  return (await response.json()) as QuestionSetSummary;
}

export async function updateQuestionSet(
  setId: string,
  input: { name: string; description?: string; version: number },
): Promise<QuestionSetSummary> {
  const response = await fetch(`${getApiBaseUrl()}/assessment/sets/${setId}`, {
    method: "PUT",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update question set (${response.status}).`,
    );
  return (await response.json()) as QuestionSetSummary;
}

export async function fetchQuestionSetVersions(
  setId: string,
  signal?: AbortSignal,
): Promise<QuestionSetVersionSummary[]> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/sets/${setId}/versions`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load version history (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersionSummary[];
}

export async function fetchQuestionSetVersion(
  versionId: string,
  signal?: AbortSignal,
): Promise<QuestionSetVersion> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/versions/${versionId}`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load question-set version (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersion;
}

export async function createQuestionSetVersion(
  setId: string,
): Promise<QuestionSetVersion> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/sets/${setId}/versions`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify({}),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to create a draft version (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersion;
}

export async function updateQuestionSetVersion(
  versionId: string,
  input: UpdateQuestionSetVersionInput,
): Promise<QuestionSetVersion> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/versions/${versionId}`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update draft settings (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersion;
}

export async function fetchQuestionBank(
  search: string,
  signal?: AbortSignal,
): Promise<QuestionBankSummary[]> {
  const query = new URLSearchParams({
    page: "1",
    pageSize: "50",
    ...(search ? { search } : {}),
  });
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/questions?${query}`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load the question bank (${response.status}).`,
    );
  const payload = (await response.json()) as { items: QuestionBankSummary[] };
  return payload.items;
}

export async function fetchQuestionDetail(
  questionId: string,
): Promise<QuestionBankDetail> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/questions/${questionId}`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load question details (${response.status}).`,
    );
  return (await response.json()) as QuestionBankDetail;
}

export async function createQuestion(
  input: CreateQuestionInput,
): Promise<QuestionBankSummary> {
  const response = await fetch(`${getApiBaseUrl()}/assessment/questions`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to create question (${response.status}).`,
    );
  return (await response.json()) as QuestionBankSummary;
}

export async function updateQuestion(
  questionId: string,
  input: UpdateQuestionInput,
): Promise<QuestionBankDetail> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/questions/${questionId}`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update question (${response.status}).`,
    );
  return (await response.json()) as QuestionBankDetail;
}

export async function addQuestionToVersion(
  versionId: string,
  input: {
    questionId: string;
    displayOrder: number;
    isMandatory: boolean;
    sectionName?: string;
  },
): Promise<QuestionSetVersion> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/versions/${versionId}/questions`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to add question (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersion;
}

export async function updateQuestionInVersion(
  versionId: string,
  rowId: string,
  input: {
    question?: CreateQuestionInput;
    points: number;
    displayOrder: number;
    timerSecondsOverride?: number | null;
    isMandatory: boolean;
    sectionName?: string | null;
    version: number;
  },
): Promise<QuestionSetVersion> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/versions/${versionId}/questions/${rowId}`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update question in this draft (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersion;
}

export async function removeQuestionFromVersion(
  versionId: string,
  rowId: string,
): Promise<QuestionSetVersion> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/versions/${versionId}/questions/${rowId}`,
    {
      method: "DELETE",
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to remove question from this draft (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersion;
}

export async function publishQuestionSetVersion(
  versionId: string,
): Promise<QuestionSetVersion> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/versions/${versionId}/publish`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to publish question set (${response.status}).`,
    );
  return (await response.json()) as QuestionSetVersion;
}

export async function inviteCandidate(
  applicationId: string,
  questionSetVersionId: string,
): Promise<{
  interviewId: string;
  interviewReferenceNumber: string;
  expiresAt: string;
  sentTo: string;
  interviewUrl: string;
}> {
  const response = await fetch(
    `${getApiBaseUrl()}/interviews/applications/${applicationId}/invite`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify({ questionSetVersionId }),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to send interview invitation (${response.status}).`,
    );
  return (await response.json()) as {
    interviewId: string;
    interviewReferenceNumber: string;
    expiresAt: string;
    sentTo: string;
    interviewUrl: string;
  };
}

export async function fetchInterviews(
  signal?: AbortSignal,
): Promise<InterviewListItem[]> {
  const response = await fetch(`${getApiBaseUrl()}/interviews`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    signal,
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load interviews (${response.status}).`,
    );
  return (await response.json()) as InterviewListItem[];
}

export async function fetchEvaluationReview(
  interviewId: string,
): Promise<EvaluationReview> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/reviews/${interviewId}`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load interview answers (${response.status}).`,
    );
  return (await response.json()) as EvaluationReview;
}

export async function fetchFileDownload(
  fileAssetId: string,
): Promise<{ url: string; expiresAt: string; contentType: string }> {
  const response = await fetch(
    `${getApiBaseUrl()}/files/${fileAssetId}/download`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load file (${response.status}).`,
    );
  return (await response.json()) as {
    url: string;
    expiresAt: string;
    contentType: string;
  };
}

export async function submitEvaluation(
  interviewId: string,
  input: {
    technicalRating: number;
    communicationRating: number;
    problemSolvingRating: number;
    culturalFitRating: number;
    overallRating: number;
    recommendation: string;
    recommendFurtherInterview: boolean;
    strengths?: string;
    weaknesses?: string;
    finalComments: string;
    questionEvaluations: Array<{
      interviewAnswerId: string;
      ratingType: string;
      isCorrect?: boolean;
      ratingValue?: number;
      comments: string;
    }>;
  },
): Promise<void> {
  const response = await fetch(
    `${getApiBaseUrl()}/assessment/evaluations/${interviewId}`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to save evaluation (${response.status}).`,
    );
}

export async function fetchOffers(
  signal?: AbortSignal,
): Promise<OfferListItem[]> {
  const response = await fetch(`${getApiBaseUrl()}/offers`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    signal,
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load offers (${response.status}).`,
    );
  return (await response.json()) as OfferListItem[];
}

export async function fetchOfferDetail(offerId: string): Promise<OfferDetail> {
  const response = await fetch(`${getApiBaseUrl()}/offers/${offerId}`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load offer (${response.status}).`,
    );
  return (await response.json()) as OfferDetail;
}

export async function createOffer(input: {
  candidateJobApplicationId: string;
  designation: string;
  department?: string;
  workMode?: string;
  workLocation?: string;
  annualCtc: number;
  currencyCode: string;
  proposedJoiningDate?: string;
  offerValidUntil?: string;
  probationMonths?: number;
  offerLetterTemplateId?: string;
}): Promise<OfferDetail> {
  const response = await fetch(`${getApiBaseUrl()}/offers`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to create offer (${response.status}).`,
    );
  return (await response.json()) as OfferDetail;
}

export async function changeOfferStatus(
  offerId: string,
  offerStatus: string,
  note?: string,
): Promise<OfferDetail> {
  const response = await fetch(`${getApiBaseUrl()}/offers/${offerId}/status`, {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify({ offerStatus, note }),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update offer (${response.status}).`,
    );
  return (await response.json()) as OfferDetail;
}

export async function fetchOfferLetterTemplates(): Promise<OfferLetterTemplate[]> {
  const response = await fetch(`${getApiBaseUrl()}/offers/templates`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
  });
  if (!response.ok)
    throw await readApiError(response, "Unable to load offer templates.");
  return (await response.json()) as OfferLetterTemplate[];
}

export async function saveOfferLetterTemplate(
  input: {
    templateCode: string;
    name: string;
    description?: string;
    subjectTemplate: string;
    bodyTemplate: string;
    isDefault: boolean;
    isActive: boolean;
  },
  templateId?: string,
): Promise<OfferLetterTemplate> {
  const response = await fetch(
    `${getApiBaseUrl()}/offers/templates${templateId ? `/${templateId}` : ""}`,
    {
      method: templateId ? "PATCH" : "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok)
    throw await readApiError(response, "Unable to save offer template.");
  return (await response.json()) as OfferLetterTemplate;
}

export async function openCandidateInterview(
  token: string,
): Promise<CandidateInterviewData> {
  const response = await fetch(`${getApiBaseUrl()}/candidate-interview/open`, {
    method: "POST",
    headers: { Accept: "application/json", "X-Interview-Token": token },
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to open interview (${response.status}).`,
    );
  return (await response.json()) as CandidateInterviewData;
}

export async function saveCandidateAnswer(
  token: string,
  questionId: string,
  answer: string,
  selectedOptions: string[] = [],
): Promise<void> {
  const response = await fetch(
    `${getApiBaseUrl()}/candidate-interview/questions/${questionId}/answer`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Interview-Token": token,
      },
      body: JSON.stringify({
        descriptiveAnswer: answer || undefined,
        selectedOptionLabels: selectedOptions.length
          ? selectedOptions
          : undefined,
      }),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to save answer (${response.status}).`,
    );
}

export async function uploadCandidateVideo(
  token: string,
  questionId: string,
  blob: Blob,
  durationSeconds: number,
): Promise<void> {
  const uploadResponse = await fetch(
    `${getApiBaseUrl()}/candidate-interview/questions/${questionId}/video-upload`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Interview-Token": token,
      },
      body: JSON.stringify({
        originalFileName: "answer.webm",
        contentType: blob.type || "video/webm",
        sizeBytes: blob.size,
      }),
    },
  );
  if (!uploadResponse.ok)
    throw await readApiError(
      uploadResponse,
      `Unable to prepare video upload (${uploadResponse.status}).`,
    );
  const upload = (await uploadResponse.json()) as {
    fileAssetId: string;
    uploadUrl: string;
    method: string;
    headers: Record<string, string>;
  };
  const objectResponse = await fetch(upload.uploadUrl, {
    method: upload.method,
    headers: upload.headers,
    body: blob,
  });
  if (!objectResponse.ok)
    throw new Error(`Unable to upload video (${objectResponse.status}).`);
  const completeResponse = await fetch(
    `${getApiBaseUrl()}/candidate-interview/questions/${questionId}/video-upload/${upload.fileAssetId}/complete`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "X-Interview-Token": token,
      },
      body: JSON.stringify({ durationSeconds }),
    },
  );
  if (!completeResponse.ok)
    throw await readApiError(
      completeResponse,
      `Unable to save video response (${completeResponse.status}).`,
    );
}

export async function submitCandidateInterview(token: string): Promise<void> {
  const response = await fetch(
    `${getApiBaseUrl()}/candidate-interview/submit`,
    {
      method: "POST",
      headers: { Accept: "application/json", "X-Interview-Token": token },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to submit interview (${response.status}).`,
    );
}

export async function updateCandidateReview(
  applicationId: string,
  input: {
    applicationStatus: string;
    currentStage: string;
    recruiterNotes: string;
    rejectionReason?: string;
    version: number;
  },
): Promise<void> {
  const currentStage =
    input.currentStage === "FINAL_REVIEW" ? "HR_REVIEW" : input.currentStage;
  const response = await fetch(
    `${getApiBaseUrl().replace(/\/api\/v1$/, "")}/api/v1/applications/${applicationId}`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify({ ...input, currentStage }),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update candidate review (${response.status}).`,
    );
}

export async function updateCandidateStatus(
  candidateId: string,
  candidateStatus: string,
): Promise<void> {
  const response = await fetch(
    `${getApiBaseUrl()}/candidates/${candidateId}/status`,
    {
      method: "PATCH",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify({ candidateStatus }),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update candidate status (${response.status}).`,
    );
}

export async function fetchCandidateDetail(
  candidateId: string,
): Promise<CandidateEditDetails> {
  const response = await fetch(`${getApiBaseUrl()}/candidates/${candidateId}`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load candidate details (${response.status}).`,
    );
  return (await response.json()) as CandidateEditDetails;
}

export async function updateCandidate(
  candidateId: string,
  input: Omit<CandidateEditDetails, "id">,
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/candidates/${candidateId}`, {
    method: "PUT",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update candidate details (${response.status}).`,
    );
}

export async function fetchSessionSummary(): Promise<SessionSummary> {
  const response = await fetch(`${getApiBaseUrl()}/internal/session`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
  });
  if (!response.ok)
    throw new Error(`Unable to load session details (${response.status}).`);
  return (await response.json()) as SessionSummary;
}

export async function fetchCompanyBranding(
  signal?: AbortSignal,
): Promise<CompanyBranding> {
  const response = await fetch(
    `${getApiBaseUrl()}/companies/current/branding`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load company branding (${response.status}).`,
    );
  return (await response.json()) as CompanyBranding;
}

export async function updateCompanyLogo(
  fileAssetId: string | null,
): Promise<CompanyBranding> {
  const response = await fetch(
    `${getApiBaseUrl()}/companies/current/branding/logo`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify({ fileAssetId }),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update the company logo (${response.status}).`,
    );
  return (await response.json()) as CompanyBranding;
}

export async function updateCompanyBranding(input: {
  displayName: string;
  legalName: string;
  industry?: string;
  websiteUrl?: string;
}): Promise<CompanyBranding> {
  const response = await fetch(
    `${getApiBaseUrl()}/companies/current/branding/details`,
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update company details (${response.status}).`,
    );
  return (await response.json()) as CompanyBranding;
}

export async function uploadCompanyLogo(
  file: File,
  companyId: string,
): Promise<CompanyBranding> {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(localStorage.getItem("accessToken")
      ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
      : {}),
  };
  const uploadResponse = await fetch(`${getApiBaseUrl()}/files/uploads`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      assetCategory: "COMPANY_LOGO",
      ownerEntityType: "COMPANY",
      ownerEntityId: companyId,
      originalFileName: file.name,
      contentType: file.type,
      sizeBytes: file.size,
    }),
  });
  if (!uploadResponse.ok)
    throw await readApiError(
      uploadResponse,
      `Unable to prepare logo upload (${uploadResponse.status}).`,
    );
  const upload = (await uploadResponse.json()) as {
    fileAssetId: string;
    uploadUrl: string;
    method: string;
    headers: Record<string, string>;
    fields?: Record<string, string>;
  };
  let objectResponse: Response;
  if (
    upload.method === "POST" &&
    upload.fields &&
    Object.keys(upload.fields).length > 0
  ) {
    const formData = new FormData();
    Object.entries(upload.fields).forEach(([key, value]) =>
      formData.append(key, value),
    );
    formData.append("file", file);
    objectResponse = await fetch(upload.uploadUrl, {
      method: upload.method,
      headers: upload.headers,
      body: formData,
    });
  } else {
    objectResponse = await fetch(upload.uploadUrl, {
      method: upload.method,
      headers: upload.headers,
      body: file,
    });
  }
  if (!objectResponse.ok)
    throw new Error(
      `Unable to upload company logo (${objectResponse.status}).`,
    );

  const completeResponse = await fetch(
    `${getApiBaseUrl()}/files/${upload.fileAssetId}/complete`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!completeResponse.ok)
    throw await readApiError(
      completeResponse,
      `Unable to confirm logo upload (${completeResponse.status}).`,
    );

  return updateCompanyLogo(upload.fileAssetId);
}

export async function fetchDashboardSummary(
  signal?: AbortSignal,
): Promise<DashboardSummary> {
  const response = await fetch(`${getApiBaseUrl()}/reports/dashboard`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    signal,
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load dashboard metrics (${response.status}).`,
    );
  const payload = (await response.json()) as DashboardSummary;
  return {
    generatedAt: payload.generatedAt,
    summary: payload.summary,
    pipeline: payload.pipeline ?? [],
    interviews: payload.interviews ?? [],
    offers: payload.offers ?? [],
  };
}

export async function fetchJobRows(
  search = "",
  signal?: AbortSignal,
): Promise<{ rows: RoleRow[]; totalItems: number }> {
  const params = new URLSearchParams({ page: "1", pageSize: "50" });
  if (search.trim()) params.set("search", search.trim());
  const response = await fetch(`${getApiBaseUrl()}/jobs?${params.toString()}`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    signal,
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load roles (${response.status}).`,
    );
  const payload = (await response.json()) as JobsResponse;
  return {
    rows: payload.items.map((job) => ({
      id: job.id,
      title: job.jobTitle,
      team: job.department ?? "Unassigned department",
      location:
        [job.workMode, job.locationCity].filter(Boolean).join(" · ") ||
        "Location not specified",
      owner:
        job.recruiters?.map((recruiter) => recruiter.displayName).join(", ") ||
        "Not assigned",
      candidates: String(job.applicationCount),
      recruiters:
        job.recruiters?.map((recruiter) => recruiter.displayName) ?? [],
      jobStatus: job.jobStatus,
      stage: statusLabel(job.jobStatus),
      tone: jobStatusTone(job.jobStatus),
      activity: job.openingDate
        ? new Date(job.openingDate).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })
        : "No opening date",
    })),
    totalItems: payload.meta.totalItems,
  };
}

export async function fetchJobDetail(jobId: string): Promise<JobEditDetails> {
  const response = await fetch(`${getApiBaseUrl()}/jobs/${jobId}`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `******'accessToken')}` }
        : {}),
    },
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load role (${response.status}).`,
    );
  const job = (await response.json()) as JobEditDetails & {
    department: string | null;
    locationCity: string | null;
    locationState: string | null;
    locationCountryCode: string | null;
    responsibilities: string | null;
    qualifications: string | null;
    maxExperienceYears: number | null;
  };
  return {
    ...job,
    recruiterUserIds: job.recruiters.map((recruiter) => recruiter.userId),
    department: job.department ?? undefined,
    responsibilities: job.responsibilities ?? undefined,
    qualifications: job.qualifications ?? undefined,
    locationCity: job.locationCity ?? undefined,
    locationState: job.locationState ?? undefined,
    locationCountryCode: job.locationCountryCode ?? undefined,
    maxExperienceYears: job.maxExperienceYears ?? undefined,
  };
}

export async function fetchAssignableRecruiters(
  signal?: AbortSignal,
): Promise<RecruiterOption[]> {
  const response = await fetch(
    `${getApiBaseUrl()}/jobs/assignable-recruiters`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `******'accessToken')}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load recruiters (${response.status}).`,
    );
  return (await response.json()) as RecruiterOption[];
}

export async function createCandidate(
  input: CreateCandidateInput,
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/candidates`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw await readApiError(
      response,
      `Unable to add candidate (${response.status}).`,
    );
  }
}

export async function createJob(input: CreateJobInput): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/jobs`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to create role (${response.status}).`,
    );
}

export async function updateJob(
  jobId: string,
  input: UpdateJobInput,
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/jobs/${jobId}`, {
    method: "PUT",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update role (${response.status}).`,
    );
}

export async function publishJob(jobId: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/jobs/${jobId}/status`, {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `******'accessToken')}` }
        : {}),
    },
    body: JSON.stringify({ jobStatus: "OPEN" }),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to publish role (${response.status}).`,
    );
}

// ---------------------------------------------------------------------------
// Workspace users
// ---------------------------------------------------------------------------

/** Roles a Company Admin may grant. Mirrors ASSIGNABLE_ROLES on the API. */
export type AssignableRoleCode =
  "COMPANY_ADMIN" | "RECRUITER" | "INTERVIEW_PANEL" | "HR";

export type UserSummary = {
  id: string;
  email: string;
  employeeId: string | null;
  firstName: string;
  lastName: string;
  displayName: string;
  jobTitle: string | null;
  department: string | null;
  status: string;
  isEnabled: boolean;
  emailVerified: boolean;
  roles: AssignableRoleCode[];
  lastLoginAt: string | null;
};

type UsersResponse = {
  items: UserSummary[];
  meta: { totalItems: number };
};

export type UserEditDetails = {
  id: string;
  email: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  employeeId: string | null;
  mobileNumber: string | null;
  jobTitle: string | null;
  department: string | null;
  roles: AssignableRoleCode[];
  isEnabled: boolean;
  status: string;
  version: number;
};

export type CreateUserInput = {
  email: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  employeeId?: string;
  mobileNumber?: string;
  jobTitle?: string;
  department?: string;
  roleCodes: AssignableRoleCode[];
};

export type UpdateUserInput = {
  email?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  employeeId?: string;
  mobileNumber?: string;
  jobTitle?: string;
  department?: string;
  version: number;
};

export async function fetchUserRows(
  search = "",
  signal?: AbortSignal,
): Promise<{ rows: UserSummary[]; totalItems: number }> {
  const params = new URLSearchParams({ page: "1", pageSize: "50" });
  if (search.trim()) params.set("search", search.trim());
  const response = await fetch(
    `${getApiBaseUrl()}/users?${params.toString()}`,
    {
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
      signal,
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load users (${response.status}).`,
    );
  const payload = (await response.json()) as UsersResponse;
  return { rows: payload.items, totalItems: payload.meta.totalItems };
}

export async function fetchUserDetail(
  userId: string,
): Promise<UserEditDetails> {
  const response = await fetch(`${getApiBaseUrl()}/users/${userId}`, {
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to load user (${response.status}).`,
    );
  return (await response.json()) as UserEditDetails;
}

export async function createUser(input: CreateUserInput): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/users`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to invite user (${response.status}).`,
    );
}

export async function updateUser(
  userId: string,
  input: UpdateUserInput,
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/users/${userId}`, {
    method: "PUT",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update user (${response.status}).`,
    );
}

export async function assignUserRoles(
  userId: string,
  roleCodes: AssignableRoleCode[],
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/users/${userId}/roles`, {
    method: "PUT",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify({ roleCodes }),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update roles (${response.status}).`,
    );
}

export async function setUserEnabled(
  userId: string,
  isEnabled: boolean,
  reason?: string,
): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/users/${userId}/enabled`, {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
    body: JSON.stringify({ isEnabled, ...(reason ? { reason } : {}) }),
  });
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to update user status (${response.status}).`,
    );
}

export async function resetUserPassword(
  userId: string,
): Promise<{ requestedAt: string }> {
  const response = await fetch(
    `${getApiBaseUrl()}/users/${userId}/password-reset`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        ...(localStorage.getItem("accessToken")
          ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
          : {}),
      },
    },
  );
  if (!response.ok)
    throw await readApiError(
      response,
      `Unable to start password reset (${response.status}).`,
    );
  return (await response.json()) as { requestedAt: string };
}

export async function deleteUser(userId: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/users/${userId}`, {
    method: "DELETE",
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
  });
  if (!response.ok && response.status !== 204)
    throw await readApiError(
      response,
      `Unable to delete user (${response.status}).`,
    );
}

export async function deleteCandidate(candidateId: string): Promise<void> {
  const response = await fetch(`${getApiBaseUrl()}/candidates/${candidateId}`, {
    method: "DELETE",
    headers: {
      Accept: "application/json",
      ...(localStorage.getItem("accessToken")
        ? { Authorization: `Bearer ${localStorage.getItem("accessToken")}` }
        : {}),
    },
  });
  if (!response.ok && response.status !== 204)
    throw await readApiError(
      response,
      `Unable to delete candidate (${response.status}).`,
    );
}
