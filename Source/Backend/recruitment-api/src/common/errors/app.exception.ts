import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES, type ErrorCode, type FieldError } from '@rms/shared';

/**
 * Base application exception.
 *
 * Every error the API returns carries a stable machine-readable `code` so the
 * client can react without string-matching a message. The message is safe to
 * show a user: it never names another tenant's resources and never explains
 * whether a resource exists but is forbidden (we return 404 for that case).
 */
export class AppException extends HttpException {
  readonly code: ErrorCode;
  readonly details?: FieldError[];
  /** Extra context for the log line only - never serialised to the client. */
  readonly logContext?: Record<string, unknown>;

  constructor(
    status: HttpStatus,
    code: ErrorCode,
    message: string,
    options?: { details?: FieldError[]; logContext?: Record<string, unknown>; cause?: unknown }
  ) {
    super({ statusCode: status, code, message }, status, { cause: options?.cause });
    this.code = code;
    this.details = options?.details;
    this.logContext = options?.logContext;
  }
}

export class ValidationException extends AppException {
  constructor(details: FieldError[], message = 'The submitted data is not valid.') {
    super(HttpStatus.BAD_REQUEST, ERROR_CODES.VALIDATION_FAILED, message, { details });
  }
}

export class UnauthenticatedException extends AppException {
  constructor(code: ErrorCode = ERROR_CODES.UNAUTHENTICATED, message = 'Authentication is required.') {
    super(HttpStatus.UNAUTHORIZED, code, message);
  }
}

export class ForbiddenException extends AppException {
  constructor(message = 'You do not have permission to perform this action.', logContext?: Record<string, unknown>) {
    super(HttpStatus.FORBIDDEN, ERROR_CODES.FORBIDDEN, message, { logContext });
  }
}

/**
 * Used for every "exists but you may not see it" case as well as genuine
 * absence, so an attacker cannot enumerate resources across tenants by
 * distinguishing 403 from 404.
 */
export class NotFoundException extends AppException {
  constructor(resource = 'Resource', logContext?: Record<string, unknown>) {
    super(HttpStatus.NOT_FOUND, ERROR_CODES.NOT_FOUND, `${resource} was not found.`, { logContext });
  }
}

export class ConflictException extends AppException {
  constructor(message: string, code: ErrorCode = ERROR_CODES.CONFLICT, details?: FieldError[]) {
    super(HttpStatus.CONFLICT, code, message, { details });
  }
}

export class ConcurrencyException extends AppException {
  constructor(resource = 'record') {
    super(
      HttpStatus.CONFLICT,
      ERROR_CODES.CONCURRENCY_CONFLICT,
      `This ${resource} was changed by someone else. Reload and try again.`
    );
  }
}

export class DuplicateCandidateException extends AppException {
  constructor(matchedOn: 'email' | 'mobile', existingCandidateId: string) {
    super(
      HttpStatus.CONFLICT,
      ERROR_CODES.DUPLICATE_CANDIDATE,
      `A candidate with this ${matchedOn} already exists in your company.`,
      {
        details: [
          {
            field: matchedOn === 'email' ? 'email' : 'mobileNumber',
            message: 'Already used by an existing candidate.',
            code: 'DUPLICATE',
          },
        ],
        // Safe to return: the duplicate is inside the caller's own tenant.
        logContext: { existingCandidateId },
      }
    );
  }
}

export class TenantContextMissingException extends AppException {
  constructor() {
    super(
      HttpStatus.BAD_REQUEST,
      ERROR_CODES.TENANT_CONTEXT_MISSING,
      'No company context was supplied for this request.'
    );
  }
}

export class TenantLoginDisabledException extends AppException {
  constructor() {
    super(
      HttpStatus.FORBIDDEN,
      ERROR_CODES.TENANT_LOGIN_DISABLED,
      'Access for your company is currently disabled. Please contact your administrator.'
    );
  }
}

export class UserDisabledException extends AppException {
  constructor() {
    super(HttpStatus.FORBIDDEN, ERROR_CODES.USER_DISABLED, 'Your account has been disabled.');
  }
}

export class MembershipInactiveException extends AppException {
  constructor() {
    super(
      HttpStatus.FORBIDDEN,
      ERROR_CODES.MEMBERSHIP_INACTIVE,
      'Your access to this company has been revoked.'
    );
  }
}

export class EntitlementLimitException extends AppException {
  constructor(featureCode: string, limit: number, used: number) {
    super(
      HttpStatus.FORBIDDEN,
      ERROR_CODES.ENTITLEMENT_LIMIT_REACHED,
      'Your plan limit has been reached. Upgrade your plan to continue.',
      { logContext: { featureCode, limit, used }, details: [{ field: featureCode, message: `Limit ${limit} reached.` }] }
    );
  }
}

export class FeatureNotAvailableException extends AppException {
  constructor(featureCode: string) {
    super(
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FEATURE_NOT_AVAILABLE,
      'This feature is not included in your current plan.',
      { logContext: { featureCode } }
    );
  }
}

export class SubscriptionInactiveException extends AppException {
  constructor(status: string) {
    super(
      HttpStatus.FORBIDDEN,
      ERROR_CODES.SUBSCRIPTION_INACTIVE,
      'Your subscription is not active. Please contact your administrator.',
      { logContext: { subscriptionStatus: status } }
    );
  }
}

export class InterviewTokenException extends AppException {
  constructor(
    code: Extract<
      ErrorCode,
      'INTERVIEW_TOKEN_INVALID' | 'INTERVIEW_TOKEN_EXPIRED' | 'INTERVIEW_ALREADY_SUBMITTED' | 'INTERVIEW_TIME_EXPIRED'
    >,
    message: string
  ) {
    // 404-ish semantics would be friendlier to an attacker probing links, so we
    // return a uniform 403 with no hint about which interview was addressed.
    super(HttpStatus.FORBIDDEN, code, message);
  }
}

export class ImmutableResourceException extends AppException {
  constructor(message: string) {
    super(HttpStatus.CONFLICT, ERROR_CODES.IMMUTABLE_RESOURCE, message);
  }
}

export class UnsupportedMediaTypeException extends AppException {
  constructor(allowed: string[]) {
    super(
      HttpStatus.UNSUPPORTED_MEDIA_TYPE,
      ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
      `File type is not allowed. Accepted types: ${allowed.join(', ')}.`
    );
  }
}

export class PayloadTooLargeException extends AppException {
  constructor(maxBytes: number) {
    super(
      HttpStatus.PAYLOAD_TOO_LARGE,
      ERROR_CODES.PAYLOAD_TOO_LARGE,
      `File is too large. Maximum size is ${Math.floor(maxBytes / 1024 / 1024)} MB.`
    );
  }
}
