import { randomUUID, createHmac } from 'node:crypto';

import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { AppConfigService } from '../../config';
import { RequestContextService, type RequestContext } from './request-context.service';

/**
 * Establishes the per-request AsyncLocalStorage scope.
 *
 * It does NOT set any tenant: that happens only after authentication, because a
 * client-supplied header must never be trusted to select a tenant.
 *
 * IP address and user agent are stored as keyed hashes so the audit trail can
 * correlate activity without retaining identifiable network data.
 */
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  constructor(
    private readonly context: RequestContextService,
    private readonly config: AppConfigService
  ) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const header = this.config.correlationIdHeader;
    const incoming = req.header(header);
    const correlationId = this.isSafeCorrelationId(incoming) ? incoming! : randomUUID();

    res.setHeader(header, correlationId);

    const store: RequestContext = {
      correlationId,
      requestedAt: new Date(),
      method: req.method,
      path: req.path,
      sourceIpHash: this.hash(req.ip),
      userAgentHash: this.hash(req.header('user-agent')),
    };

    this.context.run(store, () => next());
  }

  /** Reject anything that could be used to inject into a log line. */
  private isSafeCorrelationId(value: string | undefined): boolean {
    return !!value && value.length <= 64 && /^[A-Za-z0-9._-]+$/.test(value);
  }

  private hash(value: string | undefined): string | undefined {
    if (!value) return undefined;
    return createHmac('sha256', this.config.piiHashSecret).update(value).digest('hex').slice(0, 32);
  }
}
