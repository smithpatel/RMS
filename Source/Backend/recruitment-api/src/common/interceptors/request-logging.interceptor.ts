import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';

import { sanitiseUrl } from '../logging/redaction';
import { RequestContextService } from '../tenant/request-context.service';

/**
 * One structured line per request.
 *
 * The URL is sanitised so interview links (which carry their token in the path)
 * never land in a log, and no request or response body is ever logged.
 */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly context: RequestContextService) {}

  intercept(executionContext: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = executionContext.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const startedAt = process.hrtime.bigint();

    return next.handle().pipe(
      tap({
        next: () => this.write(request, response.statusCode, startedAt),
        error: (error: { status?: number }) => this.write(request, error?.status ?? 500, startedAt),
      })
    );
  }

  private write(request: Request, statusCode: number, startedAt: bigint): void {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const principal = this.context.principal;

    const line = {
      method: request.method,
      path: sanitiseUrl(request.originalUrl ?? request.url),
      statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      correlationId: this.context.correlationId,
      tenantId: principal?.tenantId,
      userId: principal?.userId,
    };

    if (statusCode >= 500) {
      this.logger.error(line);
    } else if (statusCode >= 400) {
      this.logger.warn(line);
    } else {
      this.logger.log(line);
    }
  }
}
