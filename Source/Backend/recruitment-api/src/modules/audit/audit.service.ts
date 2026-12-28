import { Injectable, Logger } from '@nestjs/common';
import { SENSITIVE_PERMISSIONS, type PermissionCode } from '@rms/shared';

import { type TenantTx } from '../../common/database/tenant-transaction.service';
import { redact } from '../../common/logging/redaction';
import { RequestContextService } from '../../common/tenant/request-context.service';

export type AuditOutcome = 'SUCCESS' | 'FAILURE' | 'DENIED';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  outcome?: AuditOutcome;
  failureReason?: string | null;
  isSensitiveAccess?: boolean;
  changedFields?: string[];
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

/**
 * Audit trail.
 *
 * Written inside the caller's transaction so the audit row and the business
 * change commit or roll back together - an action can never be recorded as
 * having happened when it did not, nor happen silently.
 *
 * The table is append-only three times over: no UPDATE/DELETE grant for
 * rms_app, no RLS policy for those commands, and a trigger that refuses them.
 *
 * before/after states are passed through the same redactor the logger uses, so
 * passwords, tokens, OTPs, interview links and answer keys are stripped before
 * they are persisted. Salary values are the one deliberate exception: an
 * authorised salary change records its old and new value, because that is the
 * whole point of auditing it.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  /** Fields allowed to survive redaction when the action is itself a salary change. */
  private static readonly SALARY_ACTIONS = new Set([
    'salary.updated',
    'job.salary_access_configured',
    'offer.created',
    'offer.sent',
    'evaluation.salary_recommended',
  ]);

  constructor(private readonly context: RequestContextService) {}

  async record(tx: TenantTx, entry: AuditEntry): Promise<void> {
    const requestContext = this.context.get();
    const principal = requestContext?.principal;
    const interview = requestContext?.interviewPrincipal;

    const tenantId = requestContext?.tenantId;
    if (!tenantId) {
      // Auditing without a tenant would be an orphan row; surface the bug.
      this.logger.error(`Audit entry "${entry.action}" raised with no tenant context.`);
      return;
    }

    const keepSalary = AuditService.SALARY_ACTIONS.has(entry.action);
    const before = entry.before ? this.sanitise(entry.before, keepSalary) : null;
    const after = entry.after ? this.sanitise(entry.after, keepSalary) : null;

    const actorType = principal
      ? principal.isPlatformAdmin
        ? 'SUPER_ADMIN'
        : 'USER'
      : interview
        ? 'CANDIDATE'
        : 'SYSTEM';

    await tx.$executeRaw`
      INSERT INTO rms.audit_logs
             (tenant_id, actor_user_id, actor_type, actor_display, actor_roles,
              action, entity_type, entity_id, entity_label,
              outcome, failure_reason, is_sensitive_access, changed_fields,
              before_state, after_state,
              source_ip_hash, user_agent_hash, correlation_id, request_path, http_method)
      VALUES (${tenantId}::uuid,
              ${principal?.userId ?? null}::uuid,
              ${actorType},
              ${principal?.displayName ?? null},
              ${principal?.roles ?? []}::text[],
              ${entry.action},
              ${entry.entityType},
              ${entry.entityId ?? null}::uuid,
              ${entry.entityLabel ?? null},
              ${entry.outcome ?? 'SUCCESS'},
              ${entry.failureReason ?? null},
              ${entry.isSensitiveAccess ?? false},
              ${entry.changedFields ?? null}::text[],
              ${before ? JSON.stringify(before) : null}::jsonb,
              ${after ? JSON.stringify(after) : null}::jsonb,
              ${requestContext?.sourceIpHash ?? null},
              ${requestContext?.userAgentHash ?? null},
              ${requestContext?.correlationId ?? null},
              ${requestContext?.path ?? null},
              ${requestContext?.method ?? null})
    `;
  }

  /** Convenience for the sensitive-permission case, e.g. a salary field being read. */
  async recordSensitiveAccess(
    tx: TenantTx,
    permission: PermissionCode,
    entityType: string,
    entityId: string
  ): Promise<void> {
    if (!SENSITIVE_PERMISSIONS.has(permission)) return;

    await this.record(tx, {
      action: `${permission}.accessed`,
      entityType,
      entityId,
      isSensitiveAccess: true,
    });
  }

  /**
   * Computes the changed field list and the before/after pair for an update,
   * so callers do not hand-roll (and mis-roll) diffs.
   */
  diff<T extends Record<string, unknown>>(
    before: T,
    after: Partial<T>
  ): { changedFields: string[]; before: Record<string, unknown>; after: Record<string, unknown> } {
    const changedFields: string[] = [];
    const beforeState: Record<string, unknown> = {};
    const afterState: Record<string, unknown> = {};

    for (const [key, nextValue] of Object.entries(after)) {
      const previousValue = before[key];
      if (JSON.stringify(previousValue) === JSON.stringify(nextValue)) continue;

      changedFields.push(key);
      beforeState[key] = previousValue;
      afterState[key] = nextValue;
    }

    return { changedFields, before: beforeState, after: afterState };
  }

  private sanitise(state: Record<string, unknown>, keepSalary: boolean): Record<string, unknown> {
    const redacted = redact(state);
    if (!keepSalary) return redacted;

    // Restore only the compensation keys, and only for actions whose purpose is
    // to record a compensation change.
    const salaryKeys = [
      'minSalary',
      'maxSalary',
      'currentCtc',
      'expectedCtc',
      'offeredCtc',
      'annualCtc',
      'recommendedSalary',
      'fixedComponent',
      'variableComponent',
      'joiningBonus',
    ];

    const output = { ...redacted };
    for (const key of salaryKeys) {
      if (key in state) output[key] = state[key];
    }
    return output;
  }
}
