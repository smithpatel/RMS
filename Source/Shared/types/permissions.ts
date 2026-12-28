/**
 * The permission vocabulary.
 *
 * These codes are the single source of truth for `@RequirePermissions(...)` on
 * the backend and `<PermissionGate>` on the frontend. They mirror
 * Release/Initial/Database Scripts/02_DataScripts/002_insert_permissions.sql;
 * `test/integration/permission-parity.spec.ts` fails the build if the two
 * diverge.
 *
 * Holding a permission is NEVER sufficient on its own. The backend additionally
 * evaluates, in order: tenant membership, user and company status, subscription
 * entitlement, resource assignment, and - for salary - the per-job matrix in
 * rms.job_salary_permissions.
 */

export const PERMISSIONS = {
  COMPANY_CREATE: 'company.create',
  COMPANY_READ: 'company.read',
  COMPANY_UPDATE: 'company.update',
  COMPANY_DELETE: 'company.delete',
  COMPANY_RESTORE: 'company.restore',
  COMPANY_DISABLE: 'company.disable',
  COMPANY_ENABLE_LOGIN: 'company.enable_login',
  COMPANY_UPLOAD_LOGO: 'company.upload_logo',
  COMPANY_MANAGE_SETTINGS: 'company.manage_settings',

  USER_CREATE: 'user.create',
  USER_READ: 'user.read',
  USER_UPDATE: 'user.update',
  USER_DELETE: 'user.delete',
  USER_DISABLE: 'user.disable',
  USER_ASSIGN_ROLE: 'user.assign_role',
  USER_RESET_PASSWORD: 'user.reset_password',

  JOB_CREATE: 'job.create',
  JOB_READ: 'job.read',
  JOB_UPDATE: 'job.update',
  JOB_DELETE: 'job.delete',
  JOB_ASSIGN_RECRUITER: 'job.assign_recruiter',
  JOB_ASSIGN_PANEL: 'job.assign_panel',
  JOB_ASSIGN_HR: 'job.assign_hr',
  JOB_CONFIGURE_SALARY_ACCESS: 'job.configure_salary_access',

  CANDIDATE_CREATE: 'candidate.create',
  CANDIDATE_READ: 'candidate.read',
  CANDIDATE_UPDATE: 'candidate.update',
  CANDIDATE_DELETE: 'candidate.delete',
  CANDIDATE_ASSIGN_JOB: 'candidate.assign_job',
  CANDIDATE_SEND_INTERVIEW: 'candidate.send_interview',
  CANDIDATE_VIEW_RESULT: 'candidate.view_result',

  QUESTION_CREATE: 'question.create',
  QUESTION_READ: 'question.read',
  QUESTION_UPDATE: 'question.update',
  QUESTION_DELETE: 'question.delete',

  QUESTION_SET_CREATE: 'question_set.create',
  QUESTION_SET_READ: 'question_set.read',
  QUESTION_SET_UPDATE: 'question_set.update',
  QUESTION_SET_PUBLISH: 'question_set.publish',
  QUESTION_SET_CLONE: 'question_set.clone',
  QUESTION_SET_RETIRE: 'question_set.retire',

  INTERVIEW_START: 'interview.start',
  INTERVIEW_SUBMIT: 'interview.submit',
  INTERVIEW_REVIEW: 'interview.review',
  INTERVIEW_EVALUATE: 'interview.evaluate',
  INTERVIEW_REVOKE: 'interview.revoke',

  SALARY_VIEW: 'salary.view',
  SALARY_UPDATE: 'salary.update',

  OFFER_CREATE: 'offer.create',
  OFFER_VIEW: 'offer.view',
  OFFER_SEND: 'offer.send',
  OFFER_UPDATE_STATUS: 'offer.update_status',

  REPORT_VIEW: 'report.view',
  AUDIT_VIEW: 'audit.view',
  AUDIT_EXPORT: 'audit.export',
  LOOKUP_MANAGE: 'lookup.manage',
  SUBSCRIPTION_MANAGE: 'subscription.manage',
  ENTITLEMENT_MANAGE: 'entitlement.manage',
  FILE_UPLOAD: 'file.upload',
  FILE_DOWNLOAD: 'file.download',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSION_CODES: readonly PermissionCode[] = Object.values(PERMISSIONS);

/**
 * Permissions whose use is always written to rms.audit_logs with
 * is_sensitive_access = TRUE. Mirrors permissions.is_sensitive.
 */
export const SENSITIVE_PERMISSIONS: ReadonlySet<PermissionCode> = new Set<PermissionCode>([
  PERMISSIONS.COMPANY_CREATE,
  PERMISSIONS.COMPANY_DELETE,
  PERMISSIONS.COMPANY_RESTORE,
  PERMISSIONS.COMPANY_DISABLE,
  PERMISSIONS.COMPANY_ENABLE_LOGIN,
  PERMISSIONS.USER_DELETE,
  PERMISSIONS.USER_DISABLE,
  PERMISSIONS.USER_ASSIGN_ROLE,
  PERMISSIONS.USER_RESET_PASSWORD,
  PERMISSIONS.JOB_DELETE,
  PERMISSIONS.JOB_CONFIGURE_SALARY_ACCESS,
  PERMISSIONS.CANDIDATE_DELETE,
  PERMISSIONS.CANDIDATE_SEND_INTERVIEW,
  PERMISSIONS.INTERVIEW_EVALUATE,
  PERMISSIONS.INTERVIEW_REVOKE,
  PERMISSIONS.SALARY_VIEW,
  PERMISSIONS.SALARY_UPDATE,
  PERMISSIONS.OFFER_CREATE,
  PERMISSIONS.OFFER_VIEW,
  PERMISSIONS.OFFER_SEND,
  PERMISSIONS.OFFER_UPDATE_STATUS,
  PERMISSIONS.AUDIT_VIEW,
  PERMISSIONS.AUDIT_EXPORT,
  PERMISSIONS.SUBSCRIPTION_MANAGE,
  PERMISSIONS.ENTITLEMENT_MANAGE,
]);

/**
 * Permissions that additionally require the caller to be assigned to the
 * specific job, or to own the candidate record. Mirrors
 * permissions.requires_assignment.
 */
export const ASSIGNMENT_SCOPED_PERMISSIONS: ReadonlySet<PermissionCode> =
  new Set<PermissionCode>([
    PERMISSIONS.CANDIDATE_READ,
    PERMISSIONS.CANDIDATE_UPDATE,
    PERMISSIONS.CANDIDATE_DELETE,
    PERMISSIONS.CANDIDATE_ASSIGN_JOB,
    PERMISSIONS.CANDIDATE_SEND_INTERVIEW,
    PERMISSIONS.CANDIDATE_VIEW_RESULT,
    PERMISSIONS.INTERVIEW_REVIEW,
    PERMISSIONS.INTERVIEW_EVALUATE,
    PERMISSIONS.INTERVIEW_REVOKE,
    PERMISSIONS.SALARY_VIEW,
    PERMISSIONS.SALARY_UPDATE,
    PERMISSIONS.OFFER_CREATE,
    PERMISSIONS.OFFER_VIEW,
    PERMISSIONS.OFFER_SEND,
    PERMISSIONS.OFFER_UPDATE_STATUS,
    PERMISSIONS.FILE_DOWNLOAD,
  ]);
