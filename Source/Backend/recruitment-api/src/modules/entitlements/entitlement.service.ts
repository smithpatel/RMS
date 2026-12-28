import { Injectable } from '@nestjs/common';
import {
  ENTITLED_SUBSCRIPTION_STATUSES,
  FEATURES,
  isUnlimited,
  type EffectiveEntitlement,
  type EntitlementSnapshot,
  type FeatureCode,
  type SubscriptionStatus,
} from '@rms/shared';

import { TenantTransactionService, type TenantTx } from '../../common/database/tenant-transaction.service';
import {
  EntitlementLimitException,
  FeatureNotAvailableException,
  SubscriptionInactiveException,
} from '../../common/errors';
import { RequestContextService } from '../../common/tenant/request-context.service';

interface EntitlementRow {
  feature_code: string;
  value_type: 'BOOLEAN' | 'INTEGER' | 'STRING';
  unit: string | null;
  is_metered: boolean;
  effective_value: string;
  source: 'OVERRIDE' | 'PLAN' | 'DEFAULT';
  used_quantity: string | null;
  plan_code: string;
  subscription_status: SubscriptionStatus;
  current_period_end: Date | null;
}

/**
 * Effective entitlement resolution.
 *
 * Precedence is always: tenant override (inside its effective window) ->
 * plan value -> feature default. Stripe is never consulted: a webhook only
 * moves rms.subscriptions.status, and this service derives access from the
 * database every time. A client-supplied plan or feature flag is ignored
 * outright.
 *
 * Results are memoised for the lifetime of a single request so a handler that
 * checks several features does not re-query, while a change made by another
 * request is still picked up on the next one.
 */
@Injectable()
export class EntitlementService {
  private static readonly CACHE_KEY = Symbol('entitlement-snapshot');

  constructor(
    private readonly transactions: TenantTransactionService,
    private readonly context: RequestContextService
  ) {}

  async getSnapshot(tenantId?: string): Promise<EntitlementSnapshot> {
    const resolvedTenantId = tenantId ?? this.context.requireTenantId();
    const cache = this.readCache(resolvedTenantId);
    if (cache) return cache;

    const snapshot = await this.transactions.runForTenant(resolvedTenantId, (tx) => this.load(tx));
    this.writeCache(resolvedTenantId, snapshot);
    return snapshot;
  }

  async isEnabled(feature: FeatureCode, tenantId?: string): Promise<boolean> {
    const entitlement = await this.find(feature, tenantId);
    return entitlement?.enabled ?? false;
  }

  async getLimit(feature: FeatureCode, tenantId?: string): Promise<number | null> {
    const entitlement = await this.find(feature, tenantId);
    return entitlement?.limit ?? null;
  }

  /** Throws unless the tenant's plan includes the feature. */
  async assertFeature(feature: FeatureCode, tenantId?: string): Promise<void> {
    const snapshot = await this.getSnapshot(tenantId);
    this.assertSubscriptionUsable(snapshot.subscriptionStatus);

    const entitlement = snapshot.features.find((item) => item.featureCode === feature);
    if (!entitlement?.enabled) {
      throw new FeatureNotAvailableException(feature);
    }
  }

  /**
   * Throws when adding `increment` would exceed the limit.
   *
   * Call this INSIDE the same transaction as the create it guards, passing the
   * freshly counted usage, so two concurrent requests cannot both pass the
   * check and overshoot the plan.
   */
  async assertWithinLimit(
    feature: FeatureCode,
    currentUsage: number,
    increment = 1,
    tenantId?: string
  ): Promise<void> {
    const snapshot = await this.getSnapshot(tenantId);
    this.assertSubscriptionUsable(snapshot.subscriptionStatus);

    const entitlement = snapshot.features.find((item) => item.featureCode === feature);
    if (!entitlement) return;

    if (isUnlimited(entitlement.limit)) return;

    const limit = entitlement.limit!;
    if (currentUsage + increment > limit) {
      throw new EntitlementLimitException(feature, limit, currentUsage);
    }
  }

  /** Records consumption of a metered feature for the current period. */
  async recordUsage(tx: TenantTx, tenantId: string, feature: FeatureCode, quantity = 1): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO rms.entitlement_usage
             (tenant_id, feature_definition_id, period_start, period_end, used_quantity, last_incremented_at)
      SELECT ${tenantId}::uuid,
             f.id,
             date_trunc('month', now()),
             date_trunc('month', now()) + interval '1 month',
             ${quantity}::bigint,
             now()
        FROM rms.feature_definitions f
       WHERE f.feature_code = ${feature}
      ON CONFLICT (tenant_id, feature_definition_id, period_start)
      DO UPDATE SET used_quantity       = rms.entitlement_usage.used_quantity + ${quantity}::bigint,
                    last_incremented_at = now()
    `;

    this.clearCache(tenantId);
  }

  private async find(feature: FeatureCode, tenantId?: string): Promise<EffectiveEntitlement | undefined> {
    const snapshot = await this.getSnapshot(tenantId);
    return snapshot.features.find((item) => item.featureCode === feature);
  }

  private assertSubscriptionUsable(status: string): void {
    if (!ENTITLED_SUBSCRIPTION_STATUSES.includes(status as SubscriptionStatus)) {
      throw new SubscriptionInactiveException(status);
    }
  }

  private async load(tx: TenantTx): Promise<EntitlementSnapshot> {
    const rows = await tx.$queryRaw<EntitlementRow[]>`
      WITH live_subscription AS (
          SELECT s.id, s.subscription_plan_id, s.status, s.current_period_end, p.plan_code
            FROM rms.subscriptions s
            JOIN rms.subscription_plans p ON p.id = s.subscription_plan_id
           WHERE s.is_deleted = FALSE
             AND s.status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'GRACE', 'SUSPENDED', 'CANCELLED', 'EXPIRED')
           ORDER BY CASE s.status
                      WHEN 'ACTIVE'   THEN 1
                      WHEN 'TRIALING' THEN 2
                      WHEN 'GRACE'    THEN 3
                      WHEN 'PAST_DUE' THEN 4
                      ELSE 5
                    END,
                    s.created_at DESC
           LIMIT 1
      ),
      current_usage AS (
          SELECT u.feature_definition_id, u.used_quantity
            FROM rms.entitlement_usage u
           WHERE u.period_start <= now() AND u.period_end > now()
      )
      SELECT f.feature_code,
             f.value_type,
             f.unit,
             f.is_metered,
             COALESCE(o.feature_value, spf.feature_value, f.default_value) AS effective_value,
             CASE
               WHEN o.feature_value   IS NOT NULL THEN 'OVERRIDE'
               WHEN spf.feature_value IS NOT NULL THEN 'PLAN'
               ELSE 'DEFAULT'
             END AS source,
             cu.used_quantity::text AS used_quantity,
             COALESCE(ls.plan_code, 'TRIAL')       AS plan_code,
             COALESCE(ls.status, 'EXPIRED')        AS subscription_status,
             ls.current_period_end
        FROM rms.feature_definitions f
        LEFT JOIN live_subscription ls ON TRUE
        LEFT JOIN rms.subscription_plan_features spf
               ON spf.feature_definition_id = f.id
              AND spf.subscription_plan_id = ls.subscription_plan_id
        LEFT JOIN rms.tenant_feature_overrides o
               ON o.feature_definition_id = f.id
              AND o.is_deleted = FALSE
              AND o.effective_from <= now()
              AND (o.effective_until IS NULL OR o.effective_until > now())
        LEFT JOIN current_usage cu ON cu.feature_definition_id = f.id
       ORDER BY f.feature_code
    `;

    const features: EffectiveEntitlement[] = rows.map((row) => {
      const value = row.effective_value;
      const asInteger = row.value_type === 'INTEGER' ? Number.parseInt(value, 10) : null;

      return {
        featureCode: row.feature_code as FeatureCode,
        valueType: row.value_type,
        value,
        enabled:
          row.value_type === 'BOOLEAN'
            ? value === 'true'
            : row.value_type === 'INTEGER'
              ? asInteger !== 0
              : value.length > 0,
        limit: row.value_type === 'INTEGER' ? asInteger : null,
        used: row.used_quantity !== null ? Number.parseInt(row.used_quantity, 10) : row.is_metered ? 0 : null,
        unit: row.unit,
        source: row.source,
      };
    });

    const first = rows[0];

    return {
      planCode: first?.plan_code ?? 'TRIAL',
      subscriptionStatus: first?.subscription_status ?? 'EXPIRED',
      periodEnd: first?.current_period_end ? first.current_period_end.toISOString() : null,
      features,
    };
  }

  private readCache(tenantId: string): EntitlementSnapshot | undefined {
    const store = this.context.get() as unknown as Record<symbol, Map<string, EntitlementSnapshot>> | undefined;
    return store?.[EntitlementService.CACHE_KEY]?.get(tenantId);
  }

  private writeCache(tenantId: string, snapshot: EntitlementSnapshot): void {
    const store = this.context.get() as unknown as Record<symbol, Map<string, EntitlementSnapshot>> | undefined;
    if (!store) return;
    store[EntitlementService.CACHE_KEY] ??= new Map();
    store[EntitlementService.CACHE_KEY]!.set(tenantId, snapshot);
  }

  private clearCache(tenantId: string): void {
    const store = this.context.get() as unknown as Record<symbol, Map<string, EntitlementSnapshot>> | undefined;
    store?.[EntitlementService.CACHE_KEY]?.delete(tenantId);
  }
}

export const METERED_FEATURES: readonly FeatureCode[] = [
  FEATURES.MAX_CANDIDATES,
  FEATURES.MAX_INTERVIEWS,
  FEATURES.MAX_STORAGE_MB,
  FEATURES.VIDEO_MINUTES,
];
