-- =============================================================================
-- 001_assign_platform_subscription.sql
-- -----------------------------------------------------------------------------
-- Release      : Platform subscription
-- Purpose      : Assign an active subscription to the seeded RMS platform
--                tenant used by the local Super Admin.
-- Run as       : rms_platform
-- Idempotent   : yes - inserts only when the platform tenant has no active
--                subscription.
--
-- !! NEVER RUN THIS IN PRODUCTION without an approved plan assignment !!
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

INSERT INTO rms.subscriptions
    (tenant_id, subscription_plan_id, status, source, current_period_start,
     current_period_end, activated_at, notes)
SELECT t.id, p.id, 'ACTIVE', 'MANUAL',
       date_trunc('month', now()),
       date_trunc('month', now()) + interval '1 month',
       now(),
       'Assigned to the seeded local Super Admin platform tenant'
  FROM rms.tenants t
  JOIN rms.subscription_plans p ON p.plan_code = 'ENTERPRISE'
 WHERE t.tenant_code = 'PLATFORM'
   AND t.is_deleted = FALSE
   AND NOT EXISTS (
        SELECT 1
          FROM rms.subscriptions s
         WHERE s.tenant_id = t.id
           AND s.is_deleted = FALSE
   );

DO $$
DECLARE
    v_status text;
    v_plan_code text;
BEGIN
    SELECT s.status, p.plan_code
      INTO v_status, v_plan_code
      FROM rms.subscriptions s
      JOIN rms.subscription_plans p ON p.id = s.subscription_plan_id
      JOIN rms.tenants t ON t.id = s.tenant_id
     WHERE t.tenant_code = 'PLATFORM'
       AND s.is_deleted = FALSE
     ORDER BY s.created_at DESC
     LIMIT 1;

    IF v_status IS NULL THEN
        RAISE EXCEPTION 'No active subscription found for PLATFORM tenant';
    END IF;

    RAISE NOTICE 'PLATFORM subscription: status=%, plan=%', v_status, v_plan_code;
END
$$;
