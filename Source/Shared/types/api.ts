/** Transport-level shapes shared by every endpoint. */

import type { PermissionCode } from './permissions.js';
import type { RoleCode } from './enums.js';

/** Machine-readable error codes. The HTTP status is carried separately. */
export const ERROR_CODES = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  TOKEN_INVALID: 'TOKEN_INVALID',
  FORBIDDEN: 'FORBIDDEN',
  TENANT_CONTEXT_MISSING: 'TENANT_CONTEXT_MISSING',
  TENANT_LOGIN_DISABLED: 'TENANT_LOGIN_DISABLED',
  USER_DISABLED: 'USER_DISABLED',
  MEMBERSHIP_INACTIVE: 'MEMBERSHIP_INACTIVE',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  CONCURRENCY_CONFLICT: 'CONCURRENCY_CONFLICT',
  DUPLICATE_CANDIDATE: 'DUPLICATE_CANDIDATE',
  ENTITLEMENT_LIMIT_REACHED: 'ENTITLEMENT_LIMIT_REACHED',
  FEATURE_NOT_AVAILABLE: 'FEATURE_NOT_AVAILABLE',
  SUBSCRIPTION_INACTIVE: 'SUBSCRIPTION_INACTIVE',
  INTERVIEW_TOKEN_INVALID: 'INTERVIEW_TOKEN_INVALID',
  INTERVIEW_TOKEN_EXPIRED: 'INTERVIEW_TOKEN_EXPIRED',
  INTERVIEW_ALREADY_SUBMITTED: 'INTERVIEW_ALREADY_SUBMITTED',
  INTERVIEW_TIME_EXPIRED: 'INTERVIEW_TIME_EXPIRED',
  IMMUTABLE_RESOURCE: 'IMMUTABLE_RESOURCE',
  RATE_LIMITED: 'RATE_LIMITED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  UNSUPPORTED_MEDIA_TYPE: 'UNSUPPORTED_MEDIA_TYPE',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface FieldError {
  field: string;
  message: string;
  code?: string;
}

/**
 * The single error envelope returned by every endpoint.
 * `details` is only ever populated for validation failures - it never carries
 * stack traces, SQL, or any hint about resources in another tenant.
 */
export interface ApiErrorResponse {
  statusCode: number;
  code: ErrorCode;
  message: string;
  correlationId: string;
  timestamp: string;
  path?: string;
  details?: FieldError[];
}

export interface PageMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface Paginated<T> {
  items: T[];
  meta: PageMeta;
}

export type SortDirection = 'asc' | 'desc';

export interface PageQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: SortDirection;
  search?: string;
}

export const PAGINATION_DEFAULTS = {
  page: 1,
  pageSize: 25,
  maxPageSize: 100,
} as const;

/** Resolved authorization context returned by GET /api/v1/auth/context. */
export interface AuthContext {
  userId: string;
  tenantId: string;
  companyId: string | null;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  roles: RoleCode[];
  permissions: PermissionCode[];
  isPlatformAdmin: boolean;
  tenant: {
    tenantCode: string;
    displayName: string;
    loginEnabled: boolean;
  };
  company: {
    companyCode: string;
    displayName: string;
    logoUrl: string | null;
    primaryColor: string | null;
    defaultCurrencyCode: string;
    defaultTimezone: string;
  } | null;
}

/** Correlation header echoed on every response and written to every audit row. */
export const CORRELATION_ID_HEADER = 'x-correlation-id';
export const TENANT_ID_HEADER = 'x-tenant-id';
export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
