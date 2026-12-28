import { createHash, timingSafeEqual } from 'node:crypto';

import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ERROR_CODES } from '@rms/shared';
import type { Request } from 'express';

import { AppConfigService } from '../../config';
import { PlatformPrismaService } from '../database/prisma.service';
import { INTERVIEW_TOKEN_KEY } from '../decorators/authorization.decorators';
import { InterviewTokenException } from '../errors';
import { RequestContextService, type InterviewPrincipal } from '../tenant/request-context.service';

interface TokenRow {
  token_id: string;
  token_hash: string;
  tenant_id: string;
  interview_id: string;
  candidate_id: string;
  candidate_job_application_id: string;
  expires_at: Date;
  is_revoked: boolean;
  locked_until: Date | null;
  failed_attempt_count: number;
  use_count: number;
  max_uses: number | null;
  interview_status: string;
  interview_expires_at: Date;
  tenant_login_enabled: boolean;
  tenant_status: string;
  active_session_id: string | null;
}

/**
 * Authenticates a candidate by their one-time interview link.
 *
 * Security properties:
 *   * Only the SHA-256 hash of the token is stored. Lookup uses the first 8
 *     characters of that hash (an indexed, non-secret prefix) and the full
 *     comparison is constant time, so neither the database nor the timing of
 *     this check reveals the token.
 *   * Repeated failures increment a counter and lock the token, which is what
 *     makes brute forcing a 256-bit opaque value pointless rather than merely
 *     expensive.
 *   * Expiry, revocation, replay-after-submission and tenant login state are
 *     all checked before any interview data is loaded.
 *   * Every outcome is recorded in rms.interview_events. The raw token is never
 *     written to a log, an event or an audit row.
 */
@Injectable()
export class InterviewTokenGuard implements CanActivate {
  private readonly logger = new Logger(InterviewTokenGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly platform: PlatformPrismaService,
    private readonly context: RequestContextService,
    private readonly config: AppConfigService
  ) {}

  async canActivate(executionContext: ExecutionContext): Promise<boolean> {
    const targets = [executionContext.getHandler(), executionContext.getClass()];

    if (!this.reflector.getAllAndOverride<boolean>(INTERVIEW_TOKEN_KEY, targets)) {
      return true;
    }

    const request = executionContext.switchToHttp().getRequest<
      Request & { interviewPrincipal?: InterviewPrincipal }
    >();

    const rawToken = this.extractToken(request);
    if (!rawToken) {
      throw new InterviewTokenException(ERROR_CODES.INTERVIEW_TOKEN_INVALID, 'This interview link is not valid.');
    }

    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const lookupPrefix = tokenHash.slice(0, 8);

    const rows = await this.platform.client.$queryRaw<TokenRow[]>`
      SELECT t.id                           AS token_id,
             t.token_hash                   AS token_hash,
             t.tenant_id                    AS tenant_id,
             t.interview_id                 AS interview_id,
             i.candidate_id                 AS candidate_id,
             i.candidate_job_application_id AS candidate_job_application_id,
             t.expires_at                   AS expires_at,
             t.is_revoked                   AS is_revoked,
             t.locked_until                 AS locked_until,
             t.failed_attempt_count         AS failed_attempt_count,
             t.use_count                    AS use_count,
             t.max_uses                     AS max_uses,
             i.interview_status             AS interview_status,
             i.expires_at                   AS interview_expires_at,
             tn.login_enabled               AS tenant_login_enabled,
             tn.status                      AS tenant_status,
             (SELECT s.id FROM rms.interview_sessions s
               WHERE s.interview_id = i.id AND s.session_status = 'ACTIVE'
               ORDER BY s.started_at DESC LIMIT 1) AS active_session_id
        FROM rms.interview_access_tokens t
        JOIN rms.interviews i ON i.id = t.interview_id AND i.is_deleted = FALSE
        JOIN rms.tenants   tn ON tn.id = t.tenant_id
       WHERE t.token_lookup_prefix = ${lookupPrefix}
         AND t.is_revoked = FALSE
    `;

    const match = rows.find((row) => this.hashesMatch(row.token_hash, tokenHash));

    if (!match) {
      this.logger.warn('Interview token rejected: no matching hash');
      throw new InterviewTokenException(ERROR_CODES.INTERVIEW_TOKEN_INVALID, 'This interview link is not valid.');
    }

    const now = new Date();

    if (match.locked_until && match.locked_until > now) {
      throw new InterviewTokenException(
        ERROR_CODES.INTERVIEW_TOKEN_INVALID,
        'Too many attempts. Please try again later.'
      );
    }

    if (match.is_revoked) {
      await this.recordFailure(match, 'TOKEN_REVOKED');
      throw new InterviewTokenException(ERROR_CODES.INTERVIEW_TOKEN_INVALID, 'This interview link is no longer valid.');
    }

    if (match.expires_at <= now || match.interview_expires_at <= now) {
      await this.recordFailure(match, 'TOKEN_EXPIRED');
      throw new InterviewTokenException(ERROR_CODES.INTERVIEW_TOKEN_EXPIRED, 'This interview link has expired.');
    }

    if (!match.tenant_login_enabled || match.tenant_status !== 'ACTIVE') {
      await this.recordFailure(match, 'TENANT_DISABLED');
      throw new InterviewTokenException(ERROR_CODES.INTERVIEW_TOKEN_INVALID, 'This interview is not available.');
    }

    if (['SUBMITTED', 'EVALUATED'].includes(match.interview_status)) {
      await this.recordFailure(match, 'REPLAY_AFTER_SUBMIT');
      throw new InterviewTokenException(
        ERROR_CODES.INTERVIEW_ALREADY_SUBMITTED,
        'This assessment has already been submitted.'
      );
    }

    if (['REVOKED', 'CANCELLED', 'EXPIRED'].includes(match.interview_status)) {
      await this.recordFailure(match, 'INTERVIEW_CLOSED');
      throw new InterviewTokenException(ERROR_CODES.INTERVIEW_TOKEN_INVALID, 'This interview link is no longer valid.');
    }

    if (match.max_uses !== null && match.use_count >= match.max_uses) {
      await this.recordFailure(match, 'MAX_USES_EXCEEDED');
      throw new InterviewTokenException(ERROR_CODES.INTERVIEW_TOKEN_INVALID, 'This interview link is no longer valid.');
    }

    await this.recordSuccess(match);

    const principal: InterviewPrincipal = {
      tenantId: match.tenant_id,
      interviewId: match.interview_id,
      interviewAccessTokenId: match.token_id,
      candidateId: match.candidate_id,
      candidateJobApplicationId: match.candidate_job_application_id,
      sessionId: match.active_session_id,
    };

    request.interviewPrincipal = principal;
    this.context.setInterviewPrincipal(principal);

    return true;
  }

  /** Accepts the token from the Authorization header or an explicit header, never from a query string. */
  private extractToken(request: Request): string | null {
    const header = request.header('x-interview-token');
    if (header && /^[A-Za-z0-9_-]{32,128}$/.test(header)) return header;

    const auth = request.header('authorization');
    if (auth?.toLowerCase().startsWith('interview ')) {
      const value = auth.slice('interview '.length).trim();
      if (/^[A-Za-z0-9_-]{32,128}$/.test(value)) return value;
    }

    return null;
  }

  private hashesMatch(stored: string, candidate: string): boolean {
    const a = Buffer.from(stored, 'hex');
    const b = Buffer.from(candidate, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private async recordSuccess(row: TokenRow): Promise<void> {
    await this.platform.client.$executeRaw`
      UPDATE rms.interview_access_tokens
         SET use_count            = use_count + 1,
             first_used_at        = COALESCE(first_used_at, now()),
             last_used_at         = now(),
             failed_attempt_count = 0,
             locked_until         = NULL
       WHERE id = ${row.token_id}::uuid
    `;

    await this.writeEvent(row, 'TOKEN_VALIDATED', 'INFO');
  }

  private async recordFailure(row: TokenRow, reason: string): Promise<void> {
    const { maxValidationAttempts, lockoutMinutes } = this.config.interview;

    await this.platform.client.$executeRaw`
      UPDATE rms.interview_access_tokens
         SET failed_attempt_count = failed_attempt_count + 1,
             locked_until = CASE
               WHEN failed_attempt_count + 1 >= ${maxValidationAttempts}
               THEN now() + (${lockoutMinutes}::text || ' minutes')::interval
               ELSE locked_until
             END
       WHERE id = ${row.token_id}::uuid
    `;

    await this.writeEvent(row, `TOKEN_REJECTED_${reason}`, 'SECURITY');
  }

  private async writeEvent(row: TokenRow, eventType: string, severity: string): Promise<void> {
    const requestContext = this.context.get();

    await this.platform.client.$executeRaw`
      INSERT INTO rms.interview_events
             (tenant_id, interview_id, event_type, event_severity, source_ip_hash, user_agent_hash, correlation_id, detail)
      VALUES (${row.tenant_id}::uuid,
              ${row.interview_id}::uuid,
              ${eventType},
              ${severity},
              ${requestContext?.sourceIpHash ?? null},
              ${requestContext?.userAgentHash ?? null},
              ${requestContext?.correlationId ?? null},
              '{}'::jsonb)
    `;
  }
}
