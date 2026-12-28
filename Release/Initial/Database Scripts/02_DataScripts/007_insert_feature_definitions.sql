-- =============================================================================
-- 007_insert_feature_definitions.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the feature vocabulary and the per-plan entitlement
--                matrix consumed by the backend EntitlementService.
-- Run as       : rms_platform
-- Idempotent   : yes
--
-- Rules
--   * The frontend NEVER hard-codes plan logic. It asks the API for the
--     effective entitlement set and renders EntitlementGate accordingly.
--   * The backend recomputes effective access on every request:
--         tenant override (within its effective window)
--      -> plan feature value
--      -> feature default_value
--   * '-1' means unlimited for INTEGER features. The entitlement service treats
--     any negative limit as unbounded.
--   * Stripe is never the authoritative source. Webhooks only move
--     rms.subscriptions.status; entitlements are always derived here.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

BEGIN;

-- #############################################################################
-- PART 1 - FEATURE DEFINITIONS
-- #############################################################################

INSERT INTO rms.feature_definitions
    (feature_code, display_name, description, value_type, default_value, unit, is_metered, reset_period)
VALUES
    ('MAX_USERS',
     'Maximum users',
     'Maximum number of enabled, non-deleted users in the tenant.',
     'INTEGER', '3', 'users', FALSE, NULL),

    ('MAX_ACTIVE_JOBS',
     'Maximum active jobs',
     'Maximum number of job requirements in OPEN or ON_HOLD status.',
     'INTEGER', '2', 'jobs', FALSE, NULL),

    ('MAX_CANDIDATES',
     'Candidates per month',
     'Maximum number of candidate records created within the billing period.',
     'INTEGER', '50', 'candidates', TRUE, 'MONTH'),

    ('MAX_INTERVIEWS',
     'Assessments per month',
     'Maximum number of interview invitations issued within the billing period.',
     'INTEGER', '50', 'interviews', TRUE, 'MONTH'),

    ('MAX_STORAGE_MB',
     'Storage',
     'Total S3 storage consumed by resumes, documents, video answers and offer letters.',
     'INTEGER', '512', 'MB', TRUE, 'MONTH'),

    ('VIDEO_RESPONSES',
     'Video answers',
     'Allow VIDEO_RECORDING questions and candidate video uploads.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('VIDEO_MINUTES',
     'Video minutes per month',
     'Total recorded video minutes accepted within the billing period.',
     'INTEGER', '0', 'minutes', TRUE, 'MONTH'),

    ('CUSTOM_BRANDING',
     'Custom branding',
     'Company logo, colours and branded candidate portal / e-mail templates.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('ADVANCED_REPORTING',
     'Advanced reporting',
     'Pipeline analytics, funnel conversion and panel scorecard reports.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('OFFER_LETTERS',
     'Offer letters',
     'Offer letter templates, PDF generation and offer tracking.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('API_ACCESS',
     'API access',
     'Machine-to-machine API credentials for integration with an external ATS or HRMS.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('AUDIT_EXPORT',
     'Audit export',
     'Export the tenant audit trail.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('CUSTOM_RETENTION',
     'Custom retention',
     'Configure candidate and video retention windows instead of using the platform default.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('SSO_ENABLED',
     'Single sign-on',
     'Federated sign-in through the tenant''s own identity provider.',
     'BOOLEAN', 'false', NULL, FALSE, NULL),

    ('SUPPORT_TIER',
     'Support tier',
     'Support response commitment.',
     'STRING', 'COMMUNITY', NULL, FALSE, NULL)
ON CONFLICT (feature_code) DO UPDATE
   SET display_name  = EXCLUDED.display_name,
       description   = EXCLUDED.description,
       value_type    = EXCLUDED.value_type,
       default_value = EXCLUDED.default_value,
       unit          = EXCLUDED.unit,
       is_metered    = EXCLUDED.is_metered,
       reset_period  = EXCLUDED.reset_period;

-- #############################################################################
-- PART 2 - PER-PLAN ENTITLEMENTS
-- #############################################################################

CREATE TEMP TABLE tmp_plan_features (
    plan_code    text NOT NULL,
    feature_code text NOT NULL,
    feature_value text NOT NULL
) ON COMMIT DROP;

INSERT INTO tmp_plan_features (plan_code, feature_code, feature_value) VALUES
-- ---- TRIAL ----------------------------------------------------------------
('TRIAL', 'MAX_USERS',          '5'),
('TRIAL', 'MAX_ACTIVE_JOBS',    '3'),
('TRIAL', 'MAX_CANDIDATES',     '50'),
('TRIAL', 'MAX_INTERVIEWS',     '50'),
('TRIAL', 'MAX_STORAGE_MB',     '1024'),
('TRIAL', 'VIDEO_RESPONSES',    'true'),
('TRIAL', 'VIDEO_MINUTES',      '60'),
('TRIAL', 'CUSTOM_BRANDING',    'false'),
('TRIAL', 'ADVANCED_REPORTING', 'false'),
('TRIAL', 'OFFER_LETTERS',      'true'),
('TRIAL', 'API_ACCESS',         'false'),
('TRIAL', 'AUDIT_EXPORT',       'false'),
('TRIAL', 'CUSTOM_RETENTION',   'false'),
('TRIAL', 'SSO_ENABLED',        'false'),
('TRIAL', 'SUPPORT_TIER',       'COMMUNITY'),

-- ---- STARTER --------------------------------------------------------------
('STARTER', 'MAX_USERS',          '15'),
('STARTER', 'MAX_ACTIVE_JOBS',    '10'),
('STARTER', 'MAX_CANDIDATES',     '300'),
('STARTER', 'MAX_INTERVIEWS',     '300'),
('STARTER', 'MAX_STORAGE_MB',     '5120'),
('STARTER', 'VIDEO_RESPONSES',    'false'),
('STARTER', 'VIDEO_MINUTES',      '0'),
('STARTER', 'CUSTOM_BRANDING',    'false'),
('STARTER', 'ADVANCED_REPORTING', 'false'),
('STARTER', 'OFFER_LETTERS',      'true'),
('STARTER', 'API_ACCESS',         'false'),
('STARTER', 'AUDIT_EXPORT',       'false'),
('STARTER', 'CUSTOM_RETENTION',   'false'),
('STARTER', 'SSO_ENABLED',        'false'),
('STARTER', 'SUPPORT_TIER',       'STANDARD'),

-- ---- PROFESSIONAL ---------------------------------------------------------
('PROFESSIONAL', 'MAX_USERS',          '75'),
('PROFESSIONAL', 'MAX_ACTIVE_JOBS',    '50'),
('PROFESSIONAL', 'MAX_CANDIDATES',     '2000'),
('PROFESSIONAL', 'MAX_INTERVIEWS',     '2000'),
('PROFESSIONAL', 'MAX_STORAGE_MB',     '51200'),
('PROFESSIONAL', 'VIDEO_RESPONSES',    'true'),
('PROFESSIONAL', 'VIDEO_MINUTES',      '3000'),
('PROFESSIONAL', 'CUSTOM_BRANDING',    'true'),
('PROFESSIONAL', 'ADVANCED_REPORTING', 'true'),
('PROFESSIONAL', 'OFFER_LETTERS',      'true'),
('PROFESSIONAL', 'API_ACCESS',         'false'),
('PROFESSIONAL', 'AUDIT_EXPORT',       'true'),
('PROFESSIONAL', 'CUSTOM_RETENTION',   'false'),
('PROFESSIONAL', 'SSO_ENABLED',        'false'),
('PROFESSIONAL', 'SUPPORT_TIER',       'PRIORITY'),

-- ---- ENTERPRISE -----------------------------------------------------------
('ENTERPRISE', 'MAX_USERS',          '-1'),
('ENTERPRISE', 'MAX_ACTIVE_JOBS',    '-1'),
('ENTERPRISE', 'MAX_CANDIDATES',     '-1'),
('ENTERPRISE', 'MAX_INTERVIEWS',     '-1'),
('ENTERPRISE', 'MAX_STORAGE_MB',     '512000'),
('ENTERPRISE', 'VIDEO_RESPONSES',    'true'),
('ENTERPRISE', 'VIDEO_MINUTES',      '-1'),
('ENTERPRISE', 'CUSTOM_BRANDING',    'true'),
('ENTERPRISE', 'ADVANCED_REPORTING', 'true'),
('ENTERPRISE', 'OFFER_LETTERS',      'true'),
('ENTERPRISE', 'API_ACCESS',         'true'),
('ENTERPRISE', 'AUDIT_EXPORT',       'true'),
('ENTERPRISE', 'CUSTOM_RETENTION',   'true'),
('ENTERPRISE', 'SSO_ENABLED',        'true'),
('ENTERPRISE', 'SUPPORT_TIER',       'DEDICATED');

-- -----------------------------------------------------------------------------
-- Validate the matrix before applying it
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_bad text;
BEGIN
    SELECT string_agg(DISTINCT t.feature_code, ', ')
      INTO v_bad
      FROM tmp_plan_features t
      LEFT JOIN rms.feature_definitions f ON f.feature_code = t.feature_code
     WHERE f.id IS NULL;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Unknown feature codes: %', v_bad;
    END IF;

    SELECT string_agg(DISTINCT t.plan_code, ', ')
      INTO v_bad
      FROM tmp_plan_features t
      LEFT JOIN rms.subscription_plans p ON p.plan_code = t.plan_code
     WHERE p.id IS NULL;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Unknown plan codes: %', v_bad;
    END IF;

    -- Value must parse according to the declared value_type.
    SELECT string_agg(format('%s/%s=%s', t.plan_code, t.feature_code, t.feature_value), ', ')
      INTO v_bad
      FROM tmp_plan_features t
      JOIN rms.feature_definitions f ON f.feature_code = t.feature_code
     WHERE (f.value_type = 'BOOLEAN' AND t.feature_value NOT IN ('true', 'false'))
        OR (f.value_type = 'INTEGER' AND t.feature_value !~ '^-?[0-9]+$');
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Feature values that do not match their declared value_type: %', v_bad;
    END IF;

    -- Every plan must define every feature, so effective access never depends
    -- on an accidental fallback to default_value.
    SELECT string_agg(format('%s/%s', p.plan_code, f.feature_code), ', ')
      INTO v_bad
      FROM rms.subscription_plans p
     CROSS JOIN rms.feature_definitions f
     WHERE NOT EXISTS (
            SELECT 1 FROM tmp_plan_features t
             WHERE t.plan_code = p.plan_code AND t.feature_code = f.feature_code);
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Plan/feature combinations missing from the matrix: %', v_bad;
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- Apply
-- -----------------------------------------------------------------------------
INSERT INTO rms.subscription_plan_features (subscription_plan_id, feature_definition_id, feature_value)
SELECT p.id, f.id, t.feature_value
  FROM tmp_plan_features t
  JOIN rms.subscription_plans   p ON p.plan_code    = t.plan_code
  JOIN rms.feature_definitions  f ON f.feature_code = t.feature_code
ON CONFLICT (subscription_plan_id, feature_definition_id) DO UPDATE
   SET feature_value = EXCLUDED.feature_value;

COMMIT;

DO $$
DECLARE
    v_row record;
BEGIN
    FOR v_row IN
        SELECT p.plan_code, count(*) AS features
          FROM rms.subscription_plan_features spf
          JOIN rms.subscription_plans p ON p.id = spf.subscription_plan_id
         GROUP BY p.plan_code
         ORDER BY p.plan_code
    LOOP
        RAISE NOTICE 'Plan % -> % features', v_row.plan_code, v_row.features;
    END LOOP;
END
$$;
