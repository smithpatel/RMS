-- =============================================================================
-- 011_create_database_roles.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Grant table, function and schema privileges to the database
--                roles created in 001_create_database.sql, and apply the
--                least-privilege hardening rules.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes
--
-- Separation of duties
--   rms_owner     owns every object. NOLOGIN. Never used by the application.
--   rms_migrator  member of rms_owner. Applies DDL from CI only.
--   rms_app       runtime API role. DML only, no DDL, no ownership, NOBYPASSRLS.
--   rms_platform  Super Admin / identity-resolution path. DML only, no DDL,
--                 no ownership, NOBYPASSRLS, separately credentialled.
--   rms_readonly  SELECT only, default_transaction_read_only.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

-- -----------------------------------------------------------------------------
-- 1. Make sure every object really is owned by rms_owner
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_obj record;
BEGIN
    FOR v_obj IN
        SELECT c.relname, c.relkind
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'rms'
           AND c.relkind IN ('r', 'v', 'm')
           AND c.relowner <> 'rms_owner'::regrole
    LOOP
        EXECUTE format('ALTER TABLE rms.%I OWNER TO rms_owner', v_obj.relname);
    END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 2. Reset: revoke everything, then grant back deliberately
-- -----------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES    IN SCHEMA rms FROM PUBLIC, rms_app, rms_platform, rms_readonly;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA rms FROM PUBLIC, rms_app, rms_platform, rms_readonly;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA rms FROM PUBLIC;

-- -----------------------------------------------------------------------------
-- 3. rms_app - the ordinary runtime role
-- -----------------------------------------------------------------------------
-- Broad DML, then narrowed below. RLS still governs which ROWS are visible;
-- these grants govern which OPERATIONS are even attemptable.
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA rms TO rms_app;

-- Platform-global catalogues: read only.
DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY[
        'roles', 'permissions', 'role_permissions',
        'subscription_plans', 'feature_definitions', 'subscription_plan_features',
        'lookup_lists'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON rms.%I FROM rms_app', v_table);
    END LOOP;
END
$$;

-- Append-only tables: INSERT and SELECT only, enforced by grants as well as by
-- RLS policy and by trigger (three independent layers).
DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY[
        'audit_logs',
        'tenant_status_history',
        'user_status_history',
        'password_reset_audit',
        'candidate_status_history',
        'offer_status_history',
        'interview_questions',
        'interview_events',
        'email_delivery_events',
        'evaluator_comments'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        EXECUTE format('REVOKE UPDATE, DELETE ON rms.%I FROM rms_app', v_table);
    END LOOP;
END
$$;

-- hiring_decisions: no DELETE (the supersede UPDATE is still required).
REVOKE DELETE ON rms.hiring_decisions FROM rms_app;

-- Tables reachable only through the platform connection.
REVOKE ALL ON rms.cognito_identity_links  FROM rms_app;
REVOKE ALL ON rms.stripe_webhook_events   FROM rms_app;
REVOKE ALL ON rms.release_script_history  FROM rms_app;

-- Tenants may only be created / modified by the platform path.
REVOKE INSERT, UPDATE, DELETE ON rms.tenants FROM rms_app;

-- Nobody but the owner may TRUNCATE or add referencing constraints.
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA rms FROM rms_app, rms_platform, rms_readonly;

-- -----------------------------------------------------------------------------
-- 4. rms_platform - the Super Admin / identity-resolution path
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA rms TO rms_platform;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA rms FROM rms_platform;

-- Even the platform path may not rewrite the audit trail.
DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY[
        'audit_logs', 'tenant_status_history', 'user_status_history',
        'password_reset_audit', 'candidate_status_history', 'offer_status_history',
        'interview_questions', 'interview_events', 'email_delivery_events',
        'evaluator_comments'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        EXECUTE format('REVOKE UPDATE, DELETE ON rms.%I FROM rms_platform', v_table);
    END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- 5. rms_readonly - reporting / break-glass
-- -----------------------------------------------------------------------------
GRANT SELECT ON ALL TABLES IN SCHEMA rms TO rms_readonly;
REVOKE SELECT ON rms.cognito_identity_links FROM rms_readonly;
REVOKE SELECT ON rms.interview_access_tokens FROM rms_readonly;

-- -----------------------------------------------------------------------------
-- 6. Function privileges
-- -----------------------------------------------------------------------------
-- Context helpers the application must call on every request.
GRANT EXECUTE ON FUNCTION app.current_tenant_id()                TO rms_app, rms_platform, rms_readonly;
GRANT EXECUTE ON FUNCTION app.require_tenant_id()                TO rms_app, rms_platform;
GRANT EXECUTE ON FUNCTION app.set_tenant_context(uuid)           TO rms_app, rms_platform, rms_readonly;
GRANT EXECUTE ON FUNCTION app.clear_tenant_context()             TO rms_app, rms_platform, rms_readonly;
GRANT EXECUTE ON FUNCTION app.hash_token(text)                   TO rms_app, rms_platform;
GRANT EXECUTE ON FUNCTION app.next_reference_number(text, uuid)  TO rms_app, rms_platform;
GRANT EXECUTE ON FUNCTION app.assert_rls_enabled()               TO rms_platform, rms_readonly;

-- Extension functions used inside generated columns / helpers.
GRANT EXECUTE ON FUNCTION extensions.digest(text, text)          TO rms_app, rms_platform;
GRANT EXECUTE ON FUNCTION extensions.gen_random_bytes(integer)   TO rms_app, rms_platform;

-- Trigger functions and DDL helpers are NOT executable by runtime roles; they
-- run with the owner's rights as part of trigger firing.
-- (Everything in schema `app` was revoked from PUBLIC above; only the grants
--  listed here are restored.)

-- -----------------------------------------------------------------------------
-- 7. Default privileges for objects created by future migrations
-- -----------------------------------------------------------------------------
ALTER DEFAULT PRIVILEGES FOR ROLE rms_owner IN SCHEMA rms
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO rms_app, rms_platform;

ALTER DEFAULT PRIVILEGES FOR ROLE rms_owner IN SCHEMA rms
    GRANT SELECT ON TABLES TO rms_readonly;

ALTER DEFAULT PRIVILEGES FOR ROLE rms_owner IN SCHEMA rms
    GRANT USAGE, SELECT ON SEQUENCES TO rms_app, rms_platform;

ALTER DEFAULT PRIVILEGES FOR ROLE rms_owner IN SCHEMA app
    REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- -----------------------------------------------------------------------------
-- 8. Hardening assertions
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_bad text;
BEGIN
    -- 8a. No runtime role may bypass RLS or be a superuser.
    SELECT string_agg(rolname, ', ')
      INTO v_bad
      FROM pg_roles
     WHERE rolname IN ('rms_app', 'rms_platform', 'rms_readonly')
       AND (rolbypassrls OR rolsuper OR rolcreatedb OR rolcreaterole);

    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Runtime roles hold forbidden attributes: %', v_bad;
    END IF;

    -- 8b. The runtime roles must not own any table in rms or app.
    SELECT string_agg(c.relname, ', ')
      INTO v_bad
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname IN ('rms', 'app')
       AND c.relkind = 'r'
       AND c.relowner IN ('rms_app'::regrole, 'rms_platform'::regrole, 'rms_readonly'::regrole);

    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Runtime roles must not own tables: %', v_bad;
    END IF;

    -- 8c. The runtime roles must not be able to CREATE in rms or app.
    IF has_schema_privilege('rms_app', 'rms', 'CREATE')
       OR has_schema_privilege('rms_app', 'app', 'CREATE')
       OR has_schema_privilege('rms_platform', 'rms', 'CREATE')
       OR has_schema_privilege('rms_platform', 'app', 'CREATE') THEN
        RAISE EXCEPTION 'Runtime roles must not hold CREATE on schema rms or app';
    END IF;

    RAISE NOTICE 'Database role privileges applied and verified.';
END
$$;
