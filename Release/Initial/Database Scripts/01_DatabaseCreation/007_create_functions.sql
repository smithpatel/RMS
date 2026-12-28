-- =============================================================================
-- 007_create_functions.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Tenant-context helper functions and all trigger functions.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes (CREATE OR REPLACE)
--
-- Security notes
--   * Helper functions live in the `app` schema, owned by rms_owner, and are
--     created with an explicit `SET search_path` so they cannot be hijacked by
--     a search_path manipulation.
--   * app.current_tenant_id() reads a TRANSACTION-SCOPED GUC. It is set with
--     set_config(..., is_local => true), so PostgreSQL discards it when the
--     transaction ends. A pooled connection therefore cannot leak tenant
--     context into the next checkout.
--   * The GUC is a SCOPE SELECTOR, not a privilege. It is only ever written by
--     trusted backend code from a validated Cognito token. Cross-tenant
--     references are additionally made impossible by the composite foreign keys
--     declared in 005_create_constraints.sql.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

-- #############################################################################
-- PART 1 - TENANT CONTEXT
-- #############################################################################

-- -----------------------------------------------------------------------------
-- app.current_tenant_id() - the tenant bound to the current transaction, or NULL
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.current_tenant_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
PARALLEL SAFE
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
    v_raw text;
BEGIN
    v_raw := current_setting('app.current_tenant_id', true);

    IF v_raw IS NULL OR btrim(v_raw) = '' THEN
        RETURN NULL;
    END IF;

    RETURN v_raw::uuid;
EXCEPTION
    WHEN invalid_text_representation THEN
        -- A malformed value must never be treated as "no filter".
        RETURN NULL;
END;
$$;

COMMENT ON FUNCTION app.current_tenant_id() IS
    'Returns the transaction-scoped tenant UUID, or NULL when no tenant context has been established. Every tenant RLS policy compares against this value, so NULL denies access to every tenant row.';

-- -----------------------------------------------------------------------------
-- app.require_tenant_id() - fail fast instead of silently returning no rows
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.require_tenant_id()
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog, app, pg_temp
AS $$
DECLARE
    v_tenant uuid;
BEGIN
    v_tenant := app.current_tenant_id();

    IF v_tenant IS NULL THEN
        RAISE EXCEPTION 'No tenant context established for this transaction'
            USING ERRCODE = '42501',
                  HINT = 'Call app.set_tenant_context(<uuid>) inside the transaction before touching tenant-owned tables.';
    END IF;

    RETURN v_tenant;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.set_tenant_context(uuid) - bind a tenant to the CURRENT transaction only
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.set_tenant_context(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
VOLATILE
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF p_tenant_id IS NULL THEN
        RAISE EXCEPTION 'Tenant id must not be null' USING ERRCODE = '22004';
    END IF;

    -- is_local => true : discarded automatically at COMMIT or ROLLBACK.
    PERFORM set_config('app.current_tenant_id', p_tenant_id::text, true);
END;
$$;

COMMENT ON FUNCTION app.set_tenant_context(uuid) IS
    'Binds a tenant to the current transaction. Transaction-scoped by construction, which is what prevents connection-pool tenant leakage.';

-- -----------------------------------------------------------------------------
-- app.clear_tenant_context()
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.clear_tenant_context()
RETURNS void
LANGUAGE plpgsql
VOLATILE
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    PERFORM set_config('app.current_tenant_id', '', true);
END;
$$;

-- -----------------------------------------------------------------------------
-- app.hash_token(text) - SHA-256 hex, used for interview tokens and PII hashes
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.hash_token(p_value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
STRICT
PARALLEL SAFE
SET search_path = pg_catalog, extensions, pg_temp
AS $$
    SELECT encode(extensions.digest(p_value, 'sha256'), 'hex');
$$;

COMMENT ON FUNCTION app.hash_token(text) IS
    'SHA-256 hex digest. Used so that raw interview access tokens are never persisted. The application performs the equivalent hashing in Node and uses a constant-time comparison.';

-- #############################################################################
-- PART 2 - AUDIT / CONCURRENCY TRIGGER FUNCTIONS
-- #############################################################################

-- -----------------------------------------------------------------------------
-- app.tg_set_row_audit() - maintains updated_at and the optimistic-lock version
-- -----------------------------------------------------------------------------
-- Optimistic concurrency contract:
--   the application issues  UPDATE ... WHERE id = $1 AND version = $2
--   a zero row count means a concurrent writer won and the API returns 409.
-- The trigger owns the increment so a client can never forge it.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_set_row_audit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.created_at := COALESCE(NEW.created_at, now());
        NEW.updated_at := NULL;
        NEW.version    := 1;
        RETURN NEW;
    END IF;

    -- UPDATE
    IF NEW IS NOT DISTINCT FROM OLD THEN
        RETURN NEW;
    END IF;

    NEW.created_at := OLD.created_at;
    NEW.created_by := OLD.created_by;
    NEW.updated_at := now();
    NEW.version    := OLD.version + 1;

    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_set_updated_at() - for catalogue tables that carry no version column
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND NEW IS NOT DISTINCT FROM OLD THEN
        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        NEW.created_at := OLD.created_at;
        NEW.updated_at := now();
    ELSE
        NEW.created_at := COALESCE(NEW.created_at, now());
    END IF;

    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_prevent_tenant_change() - tenant_id is immutable once written
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_prevent_tenant_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
        RAISE EXCEPTION 'tenant_id is immutable on %.% (attempted % -> %)',
            TG_TABLE_SCHEMA, TG_TABLE_NAME, OLD.tenant_id, NEW.tenant_id
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_enforce_soft_delete_fields() - keep is_deleted / deleted_at coherent
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_enforce_soft_delete_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF NEW.is_deleted THEN
        NEW.deleted_at := COALESCE(NEW.deleted_at, now());
    ELSE
        NEW.deleted_at := NULL;
        NEW.deleted_by := NULL;
    END IF;

    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_block_mutation() - append-only / immutable tables
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_block_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    RAISE EXCEPTION '%.% is append-only; % is not permitted',
        TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP
        USING ERRCODE = '42501';
END;
$$;

COMMENT ON FUNCTION app.tg_block_mutation() IS
    'Attached to immutable tables (audit_logs, interview_questions, hiring_decisions, status history). Makes the audit trail tamper-evident at the database level, independent of application code.';

-- #############################################################################
-- PART 3 - DOMAIN RULE TRIGGER FUNCTIONS
-- #############################################################################

-- -----------------------------------------------------------------------------
-- app.tg_block_published_version_change() - published question sets are frozen
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_block_published_version_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.status = 'PUBLISHED' THEN
            RAISE EXCEPTION 'Published question set version % cannot be deleted', OLD.id
                USING ERRCODE = '42501';
        END IF;
        RETURN OLD;
    END IF;

    IF OLD.status <> 'PUBLISHED' THEN
        RETURN NEW;
    END IF;

    -- Only retirement and the soft-delete audit block may change afterwards.
    IF  NEW.question_set_id    IS DISTINCT FROM OLD.question_set_id
     OR NEW.version_number     IS DISTINCT FROM OLD.version_number
     OR NEW.total_score        IS DISTINCT FROM OLD.total_score
     OR NEW.total_questions    IS DISTINCT FROM OLD.total_questions
     OR NEW.time_limit_minutes IS DISTINCT FROM OLD.time_limit_minutes
     OR NEW.passing_score      IS DISTINCT FROM OLD.passing_score
     OR NEW.navigation_mode    IS DISTINCT FROM OLD.navigation_mode
     OR NEW.shuffle_questions  IS DISTINCT FROM OLD.shuffle_questions
     OR NEW.shuffle_options    IS DISTINCT FROM OLD.shuffle_options
     OR NEW.allow_resume       IS DISTINCT FROM OLD.allow_resume
     OR NEW.instructions       IS DISTINCT FROM OLD.instructions
     OR NEW.published_at       IS DISTINCT FROM OLD.published_at
    THEN
        RAISE EXCEPTION 'Question set version % is PUBLISHED and immutable. Create a new version instead.', OLD.id
            USING ERRCODE = '42501';
    END IF;

    IF NEW.status NOT IN ('PUBLISHED', 'RETIRED') THEN
        RAISE EXCEPTION 'A PUBLISHED question set version may only move to RETIRED'
            USING ERRCODE = '42501';
    END IF;

    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_block_published_set_questions() - frozen question list
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_block_published_set_questions()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = rms, pg_catalog, pg_temp
AS $$
DECLARE
    v_version_id uuid;
    v_status     text;
BEGIN
    v_version_id := COALESCE(NEW.question_set_version_id, OLD.question_set_version_id);

    SELECT status INTO v_status
      FROM rms.question_set_versions
     WHERE id = v_version_id;

    IF v_status = 'PUBLISHED' THEN
        RAISE EXCEPTION 'Question set version % is PUBLISHED; its question list cannot be changed', v_version_id
            USING ERRCODE = '42501';
    END IF;

    RETURN COALESCE(NEW, OLD);
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_recalc_question_set_totals()
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_recalc_question_set_totals()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = rms, pg_catalog, pg_temp
AS $$
DECLARE
    v_version_id uuid;
BEGIN
    v_version_id := COALESCE(NEW.question_set_version_id, OLD.question_set_version_id);

    UPDATE rms.question_set_versions v
       SET total_questions = agg.question_count,
           total_score     = agg.score_total
      FROM (
            SELECT COUNT(*)::int                      AS question_count,
                   COALESCE(SUM(points), 0)::numeric  AS score_total
              FROM rms.question_set_questions
             WHERE question_set_version_id = v_version_id
               AND is_deleted = FALSE
           ) AS agg
     WHERE v.id = v_version_id
       AND v.status = 'DRAFT';

    RETURN NULL;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_enforce_single_correct_option()
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_enforce_single_correct_option()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = rms, pg_catalog, pg_temp
AS $$
DECLARE
    v_question_id   uuid;
    v_question_type text;
    v_auto_scored   boolean;
    v_correct_count integer;
BEGIN
    v_question_id := COALESCE(NEW.question_id, OLD.question_id);

    SELECT question_type, auto_scored
      INTO v_question_type, v_auto_scored
      FROM rms.question_bank
     WHERE id = v_question_id;

    IF v_question_type IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT COUNT(*) INTO v_correct_count
      FROM rms.question_correct_options
     WHERE question_id = v_question_id;

    IF v_question_type = 'SINGLE_CHOICE' AND v_correct_count > 1 THEN
        RAISE EXCEPTION 'A SINGLE_CHOICE question may have at most one correct option (question %)', v_question_id
            USING ERRCODE = '23514';
    END IF;

    IF v_auto_scored AND v_correct_count = 0 THEN
        RAISE EXCEPTION 'An auto-scored question must define at least one correct option (question %)', v_question_id
            USING ERRCODE = '23514';
    END IF;

    RETURN NULL;
END;
$$;

-- -----------------------------------------------------------------------------
-- app.tg_enforce_current_hiring_decision() - keep exactly one current decision
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_enforce_current_hiring_decision()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = rms, pg_catalog, pg_temp
AS $$
BEGIN
    IF NEW.is_current THEN
        UPDATE rms.hiring_decisions
           SET is_current = FALSE
         WHERE tenant_id = NEW.tenant_id
           AND candidate_job_application_id = NEW.candidate_job_application_id
           AND decision_stage = NEW.decision_stage
           AND id <> NEW.id
           AND is_current = TRUE;
    END IF;

    RETURN NULL;
END;
$$;

COMMENT ON FUNCTION app.tg_enforce_current_hiring_decision() IS
    'Supersedes the previous current decision. This is the single permitted UPDATE on rms.hiring_decisions and runs with the table owner''s rights through the AFTER trigger, so the append-only rule for application code still holds.';

-- #############################################################################
-- PART 4 - SEARCH VECTOR TRIGGER FUNCTIONS
-- #############################################################################

CREATE OR REPLACE FUNCTION app.tg_candidates_search_vector()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, extensions, pg_temp
AS $$
DECLARE
    -- STORED generated columns are computed after BEFORE triggers run, so
    -- full_name and email_normalized must be derived here from the base columns.
    v_full_name text := btrim(NEW.first_name || ' ' || COALESCE(NEW.middle_name || ' ', '') || NEW.last_name);
    v_email     text := lower(btrim(NEW.email));
BEGIN
    NEW.search_vector :=
          setweight(to_tsvector('simple', COALESCE(v_full_name, '')), 'A')
        || setweight(to_tsvector('simple', COALESCE(v_email, '')), 'B')
        || setweight(to_tsvector('simple', COALESCE(NEW.current_company, '')), 'C')
        || setweight(to_tsvector('simple', COALESCE(NEW.current_position, '')), 'C')
        || setweight(to_tsvector('simple', COALESCE(array_to_string(NEW.preferred_locations, ' '), '')), 'D');
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.tg_jobs_search_vector()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, extensions, pg_temp
AS $$
BEGIN
    NEW.search_vector :=
          setweight(to_tsvector('english', COALESCE(NEW.job_title, '')), 'A')
        || setweight(to_tsvector('simple',  COALESCE(NEW.job_reference_number, '')), 'A')
        || setweight(to_tsvector('english', COALESCE(NEW.department, '')), 'B')
        || setweight(to_tsvector('english', COALESCE(NEW.description, '')), 'C')
        || setweight(to_tsvector('english', COALESCE(NEW.responsibilities, '')), 'D');
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION app.tg_questions_search_vector()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, extensions, pg_temp
AS $$
BEGIN
    -- model_answer is deliberately excluded so the answer key can never be
    -- recovered through a full-text search ranking.
    NEW.search_vector :=
          setweight(to_tsvector('english', COALESCE(NEW.question_text, '')), 'A')
        || setweight(to_tsvector('simple',  COALESCE(NEW.question_code, '')), 'A')
        || setweight(to_tsvector('english', COALESCE(NEW.category, '')), 'B')
        || setweight(to_tsvector('simple',  COALESCE(array_to_string(NEW.tags, ' '), '')), 'C');
    RETURN NEW;
END;
$$;

-- #############################################################################
-- PART 5 - OPERATIONAL HELPER FUNCTIONS
-- #############################################################################

-- -----------------------------------------------------------------------------
-- app.next_reference_number() - human readable, tenant-scoped business keys
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.next_reference_number(p_prefix text, p_tenant_id uuid)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SET search_path = pg_catalog, extensions, pg_temp
AS $$
DECLARE
    v_suffix text;
BEGIN
    IF p_prefix !~ '^[A-Z]{2,6}$' THEN
        RAISE EXCEPTION 'Reference prefix must be 2-6 upper case letters' USING ERRCODE = '22023';
    END IF;

    v_suffix := upper(encode(extensions.gen_random_bytes(4), 'hex'));

    RETURN p_prefix
        || '-' || to_char(now() AT TIME ZONE 'UTC', 'YYYYMM')
        || '-' || v_suffix;
END;
$$;

COMMENT ON FUNCTION app.next_reference_number(text, uuid) IS
    'Generates a collision-resistant human readable reference (for example JOB-202610-8F3A91C2). The caller retries on the tenant-scoped unique index in the rare collision case.';

-- -----------------------------------------------------------------------------
-- app.assert_rls_enabled() - used by 012_schema_verification.sql and CI
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.assert_rls_enabled()
RETURNS TABLE (table_name text, rls_enabled boolean, rls_forced boolean, policy_count bigint)
LANGUAGE sql
STABLE
SET search_path = pg_catalog, pg_temp
AS $$
    SELECT c.relname::text,
           c.relrowsecurity,
           c.relforcerowsecurity,
           (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid)
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id' AND a.attnum > 0 AND NOT a.attisdropped
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
     ORDER BY c.relname;
$$;

COMMENT ON FUNCTION app.assert_rls_enabled() IS
    'Lists every table in the rms schema that has a tenant_id column, with its RLS state. A row with rls_enabled = false or policy_count = 0 is a release blocker.';
