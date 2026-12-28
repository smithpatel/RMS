/**
 * Entitlement feature vocabulary.
 *
 * Mirrors Release/Initial/Database Scripts/02_DataScripts/007_insert_feature_definitions.sql.
 *
 * The frontend never hard-codes plan logic: it asks /api/v1/entitlements for the
 * effective values and renders <EntitlementGate> from the response. The backend
 * recomputes effective access on every request as
 *   tenant override (inside its effective window)
 *   -> plan feature value
 *   -> feature default_value
 */

export const FEATURES = {
  MAX_USERS: 'MAX_USERS',
  MAX_ACTIVE_JOBS: 'MAX_ACTIVE_JOBS',
  MAX_CANDIDATES: 'MAX_CANDIDATES',
  MAX_INTERVIEWS: 'MAX_INTERVIEWS',
  MAX_STORAGE_MB: 'MAX_STORAGE_MB',
  VIDEO_RESPONSES: 'VIDEO_RESPONSES',
  VIDEO_MINUTES: 'VIDEO_MINUTES',
  CUSTOM_BRANDING: 'CUSTOM_BRANDING',
  ADVANCED_REPORTING: 'ADVANCED_REPORTING',
  OFFER_LETTERS: 'OFFER_LETTERS',
  API_ACCESS: 'API_ACCESS',
  AUDIT_EXPORT: 'AUDIT_EXPORT',
  CUSTOM_RETENTION: 'CUSTOM_RETENTION',
  SSO_ENABLED: 'SSO_ENABLED',
  SUPPORT_TIER: 'SUPPORT_TIER',
} as const;

export type FeatureCode = (typeof FEATURES)[keyof typeof FEATURES];

export const ALL_FEATURE_CODES: readonly FeatureCode[] = Object.values(FEATURES);

/** Any negative limit means unbounded. */
export const UNLIMITED = -1;

export function isUnlimited(limit: number | null | undefined): boolean {
  return limit === null || limit === undefined || limit < 0;
}

export interface EffectiveEntitlement {
  featureCode: FeatureCode;
  valueType: 'BOOLEAN' | 'INTEGER' | 'STRING';
  /** Raw stored value. Use the typed accessors below rather than parsing by hand. */
  value: string;
  enabled: boolean;
  limit: number | null;
  /** Current period consumption for metered features. */
  used: number | null;
  unit: string | null;
  source: 'OVERRIDE' | 'PLAN' | 'DEFAULT';
}

export interface EntitlementSnapshot {
  planCode: string;
  subscriptionStatus: string;
  periodEnd: string | null;
  features: EffectiveEntitlement[];
}
