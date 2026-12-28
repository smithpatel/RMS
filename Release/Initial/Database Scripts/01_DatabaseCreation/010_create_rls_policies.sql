-- =============================================================================
-- 010_create_rls_policies.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Create every Row-Level Security policy.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes (policies are dropped and recreated)
--
-- Roles referenced here are created in 001_create_database.sql; their table
-- privileges are granted in 011_create_database_roles.sql.
--
-- Policy model
-- ------------
--   rms_app       ordinary API role. Sees only rows whose tenant_id equals the
--                 transaction-scoped tenant context.
--   rms_platform  Super Admin / identity-resolution path. When a tenant context
--                 IS set it behaves exactly like rms_app; when NO context is
--                 set it may operate across tenants. This is a deliberate,
--                 separately credentialled execution path.
--   rms_readonly  reporting. SELECT only, tenant-scoped on the same terms.
--
-- Nothing in this file bypasses RLS. There is no BYPASSRLS role.
--
-- WHY SOFT DELETE IS NOT FILTERED HERE
-- ------------------------------------
-- PostgreSQL applies SELECT policies to the NEW row of an UPDATE, not only to
-- the existing row (see "Policies Applied by Command Type" in the CREATE POLICY
-- documentation). A predicate such as `is_deleted = false` inside the SELECT
-- policy therefore makes it impossible for the API role to soft delete anything:
-- the post-update row no longer satisfies the policy and the statement fails
-- with "new row violates row-level security policy". This was reproduced
-- against PostgreSQL 16 before the design was changed.
--
-- Consequently the responsibilities are split:
--   * RLS            -> tenant isolation. This is the SECURITY boundary.
--   * Data-access    -> soft-delete filtering. This is a VISIBILITY concern.
--                       The Prisma client extension injects `is_deleted = false`
--                       into every tenant-scoped read by default, and callers
--                       must opt in explicitly to see deleted rows (restore
--                       screens), which is itself permission gated.
-- Nothing is lost security-wise: a soft-deleted row is still confined to its
-- own tenant by the policies below.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

-- -----------------------------------------------------------------------------
-- Guard: the roles must already exist (001_create_database.sql)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_role text;
BEGIN
    FOREACH v_role IN ARRAY ARRAY['rms_app', 'rms_platform', 'rms_readonly'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role) THEN
            RAISE EXCEPTION 'Role % is missing. Run 001_create_database.sql first.', v_role;
        END IF;
    END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- Policy builder
-- -----------------------------------------------------------------------------
-- p_mode:
--   FULL        SELECT, INSERT, UPDATE, DELETE
--   NO_DELETE   SELECT, INSERT, UPDATE
--   APPEND_ONLY SELECT, INSERT          (immutable / audit tables)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.apply_tenant_rls(
    p_table              text,
    p_mode               text DEFAULT 'FULL',
    p_tenant_column      text DEFAULT 'tenant_id',
    p_allow_shared_rows  boolean DEFAULT false   -- true when tenant_id may be NULL (platform-supplied rows)
) RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    v_tenant_match    text;
    v_platform_scope  text;
    v_policy          text;
BEGIN
    v_tenant_match := format('%I = app.current_tenant_id()', p_tenant_column);

    IF p_allow_shared_rows THEN
        v_tenant_match := format('(%I IS NULL OR %I = app.current_tenant_id())',
                                 p_tenant_column, p_tenant_column);
    END IF;

    -- Writes always pin the row to the current tenant: a shared/platform row can
    -- never be created or modified by a tenant user, which is why the WITH CHECK
    -- expressions below use the bare equality rather than v_tenant_match.

    -- ---- drop existing -------------------------------------------------------
    FOR v_policy IN
        SELECT pol.polname
          FROM pg_policy pol
          JOIN pg_class c     ON c.oid = pol.polrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'rms' AND c.relname = p_table
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON rms.%I', v_policy, p_table);
    END LOOP;

    -- ---- rms_app -------------------------------------------------------------
    EXECUTE format(
        'CREATE POLICY %I ON rms.%I FOR SELECT TO rms_app USING (%s)',
        'p_' || p_table || '_app_select', p_table, v_tenant_match);

    EXECUTE format(
        'CREATE POLICY %I ON rms.%I FOR INSERT TO rms_app WITH CHECK (%I = app.current_tenant_id())',
        'p_' || p_table || '_app_insert', p_table, p_tenant_column);

    IF p_mode IN ('FULL', 'NO_DELETE') THEN
        EXECUTE format(
            'CREATE POLICY %I ON rms.%I FOR UPDATE TO rms_app USING (%I = app.current_tenant_id()) WITH CHECK (%I = app.current_tenant_id())',
            'p_' || p_table || '_app_update', p_table, p_tenant_column, p_tenant_column);
    END IF;

    IF p_mode = 'FULL' THEN
        EXECUTE format(
            'CREATE POLICY %I ON rms.%I FOR DELETE TO rms_app USING (%I = app.current_tenant_id())',
            'p_' || p_table || '_app_delete', p_table, p_tenant_column);
    END IF;

    -- ---- rms_readonly --------------------------------------------------------
    EXECUTE format(
        'CREATE POLICY %I ON rms.%I FOR SELECT TO rms_readonly USING (%s)',
        'p_' || p_table || '_ro_select', p_table, v_tenant_match);

    -- ---- rms_platform --------------------------------------------------------
    -- Scoped when a tenant context exists, cross-tenant only when it does not.
    v_platform_scope := format('(app.current_tenant_id() IS NULL OR %I = app.current_tenant_id()%s)',
                               p_tenant_column,
                               CASE WHEN p_allow_shared_rows THEN format(' OR %I IS NULL', p_tenant_column) ELSE '' END);

    EXECUTE format(
        'CREATE POLICY %I ON rms.%I FOR ALL TO rms_platform USING (%s) WITH CHECK (%s)',
        'p_' || p_table || '_platform', p_table, v_platform_scope, v_platform_scope);
END;
$$;

-- -----------------------------------------------------------------------------
-- Policy builder for platform-global catalogues
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.apply_catalog_rls(
    p_table        text,
    p_app_readable boolean DEFAULT true
) RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
    v_policy text;
BEGIN
    FOR v_policy IN
        SELECT pol.polname
          FROM pg_policy pol
          JOIN pg_class c     ON c.oid = pol.polrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'rms' AND c.relname = p_table
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON rms.%I', v_policy, p_table);
    END LOOP;

    IF p_app_readable THEN
        EXECUTE format('CREATE POLICY %I ON rms.%I FOR SELECT TO rms_app USING (true)',
                       'p_' || p_table || '_app_select', p_table);
        EXECUTE format('CREATE POLICY %I ON rms.%I FOR SELECT TO rms_readonly USING (true)',
                       'p_' || p_table || '_ro_select', p_table);
    END IF;

    EXECUTE format('CREATE POLICY %I ON rms.%I FOR ALL TO rms_platform USING (true) WITH CHECK (true)',
                   'p_' || p_table || '_platform', p_table);
END;
$$;

-- #############################################################################
-- PART 1 - TENANT-OWNED TABLES
-- #############################################################################

-- --- FULL (select / insert / update / delete) --------------------------------
DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY[
        'companies', 'company_settings', 'company_domains', 'company_branding',
        'users', 'user_tenant_memberships', 'user_roles',
        'subscriptions', 'tenant_feature_overrides', 'entitlement_usage',
        'stripe_customers', 'stripe_subscriptions',
        'job_requirements', 'job_required_skills', 'job_recruiters',
        'job_interview_panels', 'job_hr_users', 'job_salary_permissions',
        'candidates', 'candidate_addresses', 'candidate_skills',
        'candidate_documents', 'candidate_job_applications',
        'question_bank', 'question_options', 'question_correct_options',
        'question_sets', 'question_set_versions', 'question_set_questions',
        'interviews', 'interview_access_tokens', 'interview_sessions',
        'interview_answers', 'interview_answer_options', 'interview_video_responses',
        'candidate_evaluations', 'question_evaluations',
        'offer_letter_templates', 'offer_letters',
        'file_assets', 'notifications',
        'outbox_events', 'idempotency_keys'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        PERFORM app.apply_tenant_rls(v_table, 'FULL');
    END LOOP;
END
$$;

-- --- NO_DELETE ----------------------------------------------------------------
-- hiring_decisions allows UPDATE solely so the supersede trigger can flip
-- is_current; every other column is frozen by trg_hiring_decisions_immutable.
DO $$
BEGIN
    PERFORM app.apply_tenant_rls('hiring_decisions', 'NO_DELETE');
END
$$;

-- --- APPEND_ONLY (no UPDATE, no DELETE policy -> denied by RLS and by trigger)
DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY[
        'tenant_status_history',
        'user_status_history',
        'password_reset_audit',
        'candidate_status_history',
        'interview_questions',
        'interview_events',
        'evaluator_comments',
        'offer_status_history',
        'email_delivery_events',
        'audit_logs'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        PERFORM app.apply_tenant_rls(v_table, 'APPEND_ONLY');
    END LOOP;
END
$$;

-- --- Shared rows allowed (tenant_id may be NULL for platform-supplied rows) ----
DO $$
BEGIN
    PERFORM app.apply_tenant_rls('lookup_entries',        'FULL', 'tenant_id', true);
    PERFORM app.apply_tenant_rls('notification_templates','FULL', 'tenant_id', true);
END
$$;

-- #############################################################################
-- PART 2 - rms.tenants
-- #############################################################################
-- A tenant user may read exactly one row: its own. Only the platform path may
-- create, update or soft delete a tenant.
-- #############################################################################

DO $$
DECLARE
    v_policy text;
BEGIN
    FOR v_policy IN
        SELECT pol.polname FROM pg_policy pol
          JOIN pg_class c ON c.oid = pol.polrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'rms' AND c.relname = 'tenants'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON rms.tenants', v_policy);
    END LOOP;
END
$$;

CREATE POLICY p_tenants_app_select ON rms.tenants
    FOR SELECT TO rms_app
    USING (id = app.current_tenant_id());

CREATE POLICY p_tenants_ro_select ON rms.tenants
    FOR SELECT TO rms_readonly
    USING (id = app.current_tenant_id());

CREATE POLICY p_tenants_platform ON rms.tenants
    FOR ALL TO rms_platform
    USING (app.current_tenant_id() IS NULL OR id = app.current_tenant_id())
    WITH CHECK (app.current_tenant_id() IS NULL OR id = app.current_tenant_id());

-- #############################################################################
-- PART 3 - PLATFORM-GLOBAL CATALOGUES (readable by the API, writable by platform)
-- #############################################################################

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
        PERFORM app.apply_catalog_rls(v_table, true);
    END LOOP;
END
$$;

-- #############################################################################
-- PART 4 - PLATFORM-ONLY TABLES (invisible to rms_app)
-- #############################################################################
-- No rms_app policy is created, so RLS denies the ordinary API role completely.
-- These are reached exclusively through the platform connection:
--   cognito_identity_links  - read during authentication, before tenant context
--   stripe_webhook_events   - written by the webhook handler, before tenant resolution
--   release_script_history  - schema metadata, never application data
-- #############################################################################

DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY['cognito_identity_links', 'stripe_webhook_events', 'release_script_history'];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        PERFORM app.apply_catalog_rls(v_table, false);
    END LOOP;
END
$$;

-- #############################################################################
-- PART 5 - VERIFICATION
-- #############################################################################

DO $$
DECLARE
    v_missing text;
BEGIN
    -- Every table must have at least one policy, otherwise FORCE RLS makes it
    -- unusable and the omission would surface only at runtime.
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_missing
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'Tables with RLS forced but no policy: %', v_missing;
    END IF;

    -- Every tenant-owned table must have a tenant-scoped rms_app SELECT policy.
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_missing
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id'
                         AND a.attnum > 0 AND NOT a.attisdropped
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND NOT EXISTS (
            SELECT 1 FROM pg_policy p
             WHERE p.polrelid = c.oid
               AND p.polname = 'p_' || c.relname || '_app_select'
       )
       AND c.relname NOT IN ('cognito_identity_links', 'stripe_webhook_events');

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'Tenant-owned tables without an rms_app SELECT policy: %', v_missing;
    END IF;

    RAISE NOTICE 'RLS policies created and verified.';
END
$$;
