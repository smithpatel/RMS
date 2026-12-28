-- =============================================================================
-- 006_insert_subscription_plans.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the subscription plan catalogue.
-- Run as       : rms_platform
-- Idempotent   : yes - conflict-safe on plan_code
--
-- Stripe
--   stripe_product_id / stripe_price_id are intentionally left NULL. The
--   initial release assigns plans manually; when Stripe Billing is switched on
--   these columns are populated by the billing module's catalogue sync, which
--   is why no Stripe identifier is hard-coded in a release script.
--
-- Prices are the list price in INR. Currency conversion and regional pricing
-- are a Stripe concern, not a database concern.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

INSERT INTO rms.subscription_plans
    (plan_code, display_name, description, billing_interval, price_amount, currency_code,
     trial_period_days, is_public, is_active, sort_order)
VALUES
    ('TRIAL',
     'Trial',
     'Time-limited evaluation plan. Full assessment workflow with small limits and no custom branding.',
     'MONTH',       0.00, 'INR', 14, TRUE, TRUE, 10),

    ('STARTER',
     'Starter',
     'For small teams running a handful of open roles. Core recruitment workflow, no video answers.',
     'MONTH',    4999.00, 'INR',  0, TRUE, TRUE, 20),

    ('PROFESSIONAL',
     'Professional',
     'For growing recruitment teams. Video answers, offer letters, advanced reporting and custom branding.',
     'MONTH',   14999.00, 'INR', 14, TRUE, TRUE, 30),

    ('ENTERPRISE',
     'Enterprise',
     'For large organisations. Unlimited core usage, API access, audit export and configurable retention.',
     'MONTH',   49999.00, 'INR',  0, FALSE, TRUE, 40)
ON CONFLICT (plan_code) DO UPDATE
   SET display_name      = EXCLUDED.display_name,
       description       = EXCLUDED.description,
       billing_interval  = EXCLUDED.billing_interval,
       price_amount      = EXCLUDED.price_amount,
       currency_code     = EXCLUDED.currency_code,
       trial_period_days = EXCLUDED.trial_period_days,
       is_public         = EXCLUDED.is_public,
       is_active         = EXCLUDED.is_active,
       sort_order        = EXCLUDED.sort_order;

DO $$
DECLARE
    v_count integer;
BEGIN
    SELECT count(*) INTO v_count
      FROM rms.subscription_plans
     WHERE plan_code IN ('TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE');

    IF v_count <> 4 THEN
        RAISE EXCEPTION 'Expected 4 subscription plans, found %', v_count;
    END IF;

    RAISE NOTICE 'Subscription plans seeded (%).', v_count;
END
$$;
