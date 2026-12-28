import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ERROR_CODES, type ApiErrorResponse, type ErrorCode, type FieldError } from '@rms/shared';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';

import { AppConfigService } from '../../config';
import { AppException } from '../errors';
import { sanitiseUrl } from '../logging/redaction';
import { RequestContextService } from '../tenant/request-context.service';

/**
 * The single place an error becomes an HTTP response.
 *
 * Guarantees:
 *   * One envelope shape for every failure, carrying a stable `code` and the
 *     correlation id so support can find the matching log line.
 *   * No stack traces, SQL, Prisma metadata or constraint names ever reach the
 *     client in production.
 *   * Database constraint violations are translated into business messages, so
 *     a race that slips past an application check still produces a sensible 409
 *     rather than a 500.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  constructor(
    private readonly context: RequestContextService,
    private readonly config: AppConfigService
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request>();

    const correlationId = this.context.correlationId;
    const resolved = this.resolve(exception);

    const body: ApiErrorResponse = {
      statusCode: resolved.status,
      code: resolved.code,
      message: resolved.message,
      correlationId,
      timestamp: new Date().toISOString(),
      path: request ? sanitiseUrl(request.originalUrl ?? request.url) : undefined,
      ...(resolved.details ? { details: resolved.details } : {}),
    };

    this.log(exception, resolved, correlationId, body.path);

    response.status(resolved.status).json(body);
  }

  private resolve(exception: unknown): {
    status: number;
    code: ErrorCode;
    message: string;
    details?: FieldError[];
  } {
    if (exception instanceof AppException) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        details: exception.details,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.fromPrisma(exception);
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      // A malformed query is our bug, not the caller's - say nothing useful.
      return {
        status: HttpStatus.INTERNAL_SERVER_ERROR,
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'Something went wrong. Please try again.',
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const message =
        typeof payload === 'string'
          ? payload
          : ((payload as { message?: string | string[] }).message ?? exception.message);

      return {
        status,
        code: this.codeForStatus(status),
        message: Array.isArray(message) ? message.join(' ') : message,
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Something went wrong. Please try again.',
    };
  }

  /**
   * Translates the database's last line of defence into a business response.
   * The constraint name is used for routing but never returned.
   */
  private fromPrisma(error: Prisma.PrismaClientKnownRequestError): {
    status: number;
    code: ErrorCode;
    message: string;
    details?: FieldError[];
  } {
    const constraint = String(
      (error.meta as { constraint?: string | string[]; target?: string | string[] } | undefined)?.constraint ??
        (error.meta as { target?: string | string[] } | undefined)?.target ??
        ''
    );

    switch (error.code) {
      case 'P2002': {
        if (constraint.includes('uq_candidates_tenant_email')) {
          return {
            status: HttpStatus.CONFLICT,
            code: ERROR_CODES.DUPLICATE_CANDIDATE,
            message: 'A candidate with this email already exists in your company.',
            details: [{ field: 'email', message: 'Already used by an existing candidate.', code: 'DUPLICATE' }],
          };
        }
        if (constraint.includes('uq_candidates_tenant_mobile')) {
          return {
            status: HttpStatus.CONFLICT,
            code: ERROR_CODES.DUPLICATE_CANDIDATE,
            message: 'A candidate with this mobile number already exists in your company.',
            details: [{ field: 'mobileNumber', message: 'Already used by an existing candidate.', code: 'DUPLICATE' }],
          };
        }
        if (constraint.includes('uq_application_open_per_candidate_job')) {
          return {
            status: HttpStatus.CONFLICT,
            code: ERROR_CODES.CONFLICT,
            message: 'This candidate already has an open application for this job.',
          };
        }
        if (constraint.includes('uq_users_tenant_email')) {
          return {
            status: HttpStatus.CONFLICT,
            code: ERROR_CODES.CONFLICT,
            message: 'A user with this email already exists in your company.',
            details: [{ field: 'email', message: 'Already in use.', code: 'DUPLICATE' }],
          };
        }
        return {
          status: HttpStatus.CONFLICT,
          code: ERROR_CODES.CONFLICT,
          message: 'That value is already in use.',
        };
      }

      case 'P2003':
        return {
          status: HttpStatus.BAD_REQUEST,
          code: ERROR_CODES.VALIDATION_FAILED,
          message: 'One of the referenced records does not exist or is not available to you.',
        };

      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          code: ERROR_CODES.NOT_FOUND,
          message: 'The requested record was not found.',
        };

      default:
        break;
    }

    // Raised by our own triggers and RLS policies.
    const dbMessage = error.message;

    if (dbMessage.includes('violates row-level security policy')) {
      return {
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        message: 'You do not have permission to perform this action.',
      };
    }

    if (dbMessage.includes('is PUBLISHED and immutable') || dbMessage.includes('append-only')) {
      return {
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.IMMUTABLE_RESOURCE,
        message: 'This record can no longer be changed.',
      };
    }

    if (dbMessage.includes('tenant_id is immutable')) {
      return {
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        message: 'You do not have permission to perform this action.',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Something went wrong. Please try again.',
    };
  }

  private codeForStatus(status: number): ErrorCode {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return ERROR_CODES.VALIDATION_FAILED;
      case HttpStatus.UNAUTHORIZED:
        return ERROR_CODES.UNAUTHENTICATED;
      case HttpStatus.FORBIDDEN:
        return ERROR_CODES.FORBIDDEN;
      case HttpStatus.NOT_FOUND:
        return ERROR_CODES.NOT_FOUND;
      case HttpStatus.CONFLICT:
        return ERROR_CODES.CONFLICT;
      case HttpStatus.PAYLOAD_TOO_LARGE:
        return ERROR_CODES.PAYLOAD_TOO_LARGE;
      case HttpStatus.UNSUPPORTED_MEDIA_TYPE:
        return ERROR_CODES.UNSUPPORTED_MEDIA_TYPE;
      case HttpStatus.TOO_MANY_REQUESTS:
        return ERROR_CODES.RATE_LIMITED;
      case HttpStatus.SERVICE_UNAVAILABLE:
        return ERROR_CODES.SERVICE_UNAVAILABLE;
      default:
        return status >= 500 ? ERROR_CODES.INTERNAL_ERROR : ERROR_CODES.VALIDATION_FAILED;
    }
  }

  private log(
    exception: unknown,
    resolved: { status: number; code: ErrorCode },
    correlationId: string,
    path: string | undefined
  ): void {
    const principal = this.context.principal;
    const base = {
      correlationId,
      path,
      code: resolved.code,
      status: resolved.status,
      tenantId: principal?.tenantId,
      userId: principal?.userId,
      ...(exception instanceof AppException ? exception.logContext : {}),
    };

    if (resolved.status >= 500) {
      this.logger.error(base, exception instanceof Error ? exception.stack : String(exception));
      return;
    }

    if (resolved.status === HttpStatus.FORBIDDEN || resolved.status === HttpStatus.UNAUTHORIZED) {
      // Authorization failures are security signal - always keep them.
      this.logger.warn(base);
      return;
    }

    if (!this.config.isProduction) {
      this.logger.debug(base);
    }
  }
}
