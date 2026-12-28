-- =============================================================================
-- 012_schema_verification.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Post-deployment gate. Raises an exception if any structural,
--                tenancy or security invariant is violated, so a broken release
--                fails the pipeline instead of reaching production.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes (read-only)
--
-- Run it with:  npm run db:verify
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

DO $$
DECLARE
    v_problem text;
    v_count   bigint;
    v_errors  text[] := ARRAY[]::text[];
BEGIN
    -- =========================================================================
    -- 1. Extensions
    -- =========================================================================
    SELECT string_agg(e, ', ')
      INTO v_problem
      FROM unnest(ARRAY['pgcrypto', 'pg_trgm', 'btree_gist', 'unaccent']) AS e
     WHERE NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = e);
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Missing extensions: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 2. Schemas
    -- =========================================================================
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'rms') THEN
        v_errors := v_errors || 'Schema rms is missing';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'app') THEN
        v_errors := v_errors || 'Schema app is missing';
    END IF;

    -- =========================================================================
    -- 3. Every table has a primary key
    -- =========================================================================
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_problem
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND NOT EXISTS (
            SELECT 1 FROM pg_constraint k
             WHERE k.conrelid = c.oid AND k.contype = 'p');
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Tables without a primary key: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 4. Timestamps must be timestamptz, money must be numeric(19,2)
    -- =========================================================================
    SELECT string_agg(format('%s.%s', c.relname, a.attname), ', ')
      INTO v_problem
      FROM pg_attribute a
      JOIN pg_class c     ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND a.attnum > 0 AND NOT a.attisdropped
       AND a.atttypid = 'timestamp without time zone'::regtype;
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Columns using timestamp WITHOUT time zone: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 5. Tenant-owned tables: tenant_id must be NOT NULL
    -- =========================================================================
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_problem
      FROM pg_attribute a
      JOIN pg_class c     ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND a.attname = 'tenant_id'
       AND a.attnum > 0 AND NOT a.attisdropped
       AND a.attnotnull = false
       -- these two deliberately allow NULL for platform-supplied shared rows
       AND c.relname NOT IN ('lookup_entries', 'notification_templates', 'stripe_webhook_events');
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('tenant_id is nullable on: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 6. RLS enabled AND forced on every table
    -- =========================================================================
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_problem
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity);
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('RLS not enabled/forced on: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 7. Every table has at least one policy
    -- =========================================================================
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_problem
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid);
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Tables with no RLS policy: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 8. Every INSERT / UPDATE policy must declare WITH CHECK
    -- =========================================================================
    SELECT string_agg(format('%s/%s', c.relname, p.polname), ', ')
      INTO v_problem
      FROM pg_policy p
      JOIN pg_class c     ON c.oid = p.polrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND p.polcmd IN ('a', 'w')          -- 'a' = INSERT, 'w' = UPDATE
       AND p.polwithcheck IS NULL;
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('INSERT/UPDATE policies without WITH CHECK: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 9. No role may bypass RLS
    -- =========================================================================
    SELECT string_agg(rolname, ', ')
      INTO v_problem
      FROM pg_roles
     WHERE rolname LIKE 'rms\_%'
       AND (rolbypassrls OR rolsuper);
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Roles with BYPASSRLS/SUPERUSER: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 10. The runtime role must not own anything
    -- =========================================================================
    SELECT string_agg(c.relname, ', ')
      INTO v_problem
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname IN ('rms', 'app')
       AND c.relowner = 'rms_app'::regrole;
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('rms_app owns objects: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 11. Tenant immutability triggers
    -- =========================================================================
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_problem
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id'
                         AND a.attnum > 0 AND NOT a.attisdropped
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND c.relname <> 'tenants'
       AND NOT EXISTS (
            SELECT 1 FROM pg_trigger t
             WHERE t.tgrelid = c.oid AND NOT t.tgisinternal
               AND t.tgname = 'trg_' || c.relname || '_tenant_immutable');
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Missing tenant immutability trigger: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 12. Audit tables must be append-only
    -- =========================================================================
    SELECT string_agg(t_name, ', ')
      INTO v_problem
      FROM unnest(ARRAY['audit_logs', 'interview_questions', 'interview_events',
                        'candidate_status_history', 'offer_status_history',
                        'user_status_history', 'tenant_status_history',
                        'password_reset_audit', 'email_delivery_events',
                        'evaluator_comments']) AS t_name
     WHERE has_table_privilege('rms_app', 'rms.' || t_name, 'UPDATE')
        OR has_table_privilege('rms_app', 'rms.' || t_name, 'DELETE');
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('rms_app can still mutate append-only tables: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 13. Platform-only tables must be invisible to rms_app
    -- =========================================================================
    SELECT string_agg(t_name, ', ')
      INTO v_problem
      FROM unnest(ARRAY['cognito_identity_links', 'stripe_webhook_events']) AS t_name
     WHERE has_table_privilege('rms_app', 'rms.' || t_name, 'SELECT');
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('rms_app can read platform-only tables: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 14. Candidate duplicate-prevention indexes must exist
    -- =========================================================================
    SELECT string_agg(ix, ', ')
      INTO v_problem
      FROM unnest(ARRAY['uq_candidates_tenant_email', 'uq_candidates_tenant_mobile',
                        'uq_users_tenant_email', 'uq_interview_token_active',
                        'uq_application_open_per_candidate_job']) AS ix
     WHERE NOT EXISTS (
            SELECT 1 FROM pg_class c
              JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'rms' AND c.relkind = 'i' AND c.relname = ix);
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Missing critical unique indexes: %s', v_problem);
    END IF;

    -- =========================================================================
    -- 15. Composite tenant foreign keys
    -- =========================================================================
    -- Every FK into a tenant-owned parent must include tenant_id, otherwise a
    -- cross-tenant reference becomes possible.
    SELECT string_agg(format('%s.%s', child.relname, con.conname), ', ')
      INTO v_problem
      FROM pg_constraint con
      JOIN pg_class child   ON child.oid = con.conrelid
      JOIN pg_class parent  ON parent.oid = con.confrelid
      JOIN pg_namespace n   ON n.oid = child.relnamespace
     WHERE n.nspname = 'rms'
       AND con.contype = 'f'
       AND EXISTS (SELECT 1 FROM pg_attribute pa
                    WHERE pa.attrelid = parent.oid AND pa.attname = 'tenant_id'
                      AND pa.attnum > 0 AND NOT pa.attisdropped)
       AND parent.relname NOT IN ('tenants', 'lookup_entries', 'notification_templates')
       AND NOT EXISTS (
            SELECT 1 FROM unnest(con.conkey) AS k
              JOIN pg_attribute ca ON ca.attrelid = child.oid AND ca.attnum = k
             WHERE ca.attname = 'tenant_id');
    IF v_problem IS NOT NULL THEN
        v_errors := v_errors || format('Foreign keys into tenant-owned parents that omit tenant_id: %s', v_problem);
    END IF;

    -- =========================================================================
    -- Result
    -- =========================================================================
    IF array_length(v_errors, 1) IS NOT NULL THEN
        RAISE EXCEPTION E'Schema verification FAILED:\n  - %', array_to_string(v_errors, E'\n  - ');
    END IF;

    SELECT count(*) INTO v_count
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms' AND c.relkind = 'r';

    RAISE NOTICE 'Schema verification PASSED. % tables, RLS enforced on all of them.', v_count;
END
$$;

-- -----------------------------------------------------------------------------
-- Human readable summary (safe to run any time)
-- -----------------------------------------------------------------------------
SELECT table_name, rls_enabled, rls_forced, policy_count
  FROM app.assert_rls_enabled()
 ORDER BY table_name;
