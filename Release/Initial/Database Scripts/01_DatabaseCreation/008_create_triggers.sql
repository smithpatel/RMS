-- =============================================================================
-- 008_create_triggers.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Attach the trigger functions created in 007 to the tables.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes (DROP TRIGGER IF EXISTS before each CREATE TRIGGER)
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

-- -----------------------------------------------------------------------------
-- Helper: (re)create a trigger idempotently
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.recreate_trigger(
    p_trigger   text,
    p_table     text,
    p_timing    text,     -- 'BEFORE' | 'AFTER'
    p_events    text,     -- e.g. 'INSERT OR UPDATE'
    p_for_each  text,     -- 'ROW' | 'STATEMENT'
    p_function  text,     -- fully qualified function name
    p_when      text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON rms.%I', p_trigger, p_table);
    EXECUTE format(
        'CREATE TRIGGER %I %s %s ON rms.%I FOR EACH %s %s EXECUTE FUNCTION %s()',
        p_trigger, p_timing, p_events, p_table, p_for_each,
        COALESCE('WHEN (' || p_when || ')', ''), p_function
    );
END;
$$;

-- #############################################################################
-- PART 1 - ROW AUDIT (updated_at + optimistic-lock version)
-- #############################################################################

DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY[
        'tenants', 'companies', 'company_settings', 'company_domains', 'company_branding',
        'users', 'user_tenant_memberships', 'user_roles',
        'subscriptions', 'tenant_feature_overrides', 'entitlement_usage',
        'stripe_customers', 'stripe_subscriptions',
        'lookup_entries',
        'job_requirements', 'job_required_skills', 'job_recruiters',
        'job_interview_panels', 'job_hr_users', 'job_salary_permissions',
        'candidates', 'candidate_addresses', 'candidate_skills',
        'candidate_documents', 'candidate_job_applications',
        'question_bank', 'question_options', 'question_sets',
        'question_set_versions', 'question_set_questions',
        'interviews', 'interview_access_tokens', 'interview_sessions',
        'interview_answers', 'interview_video_responses',
        'candidate_evaluations', 'question_evaluations',
        'offer_letter_templates', 'offer_letters',
        'file_assets', 'notification_templates', 'notifications'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        PERFORM app.recreate_trigger(
            'trg_' || v_table || '_row_audit', v_table,
            'BEFORE', 'INSERT OR UPDATE', 'ROW', 'app.tg_set_row_audit'
        );
    END LOOP;
END
$$;

-- Catalogue tables: timestamps only, no version column.
DO $$
DECLARE
    v_table  text;
    v_tables text[] := ARRAY[
        'roles', 'permissions', 'subscription_plans', 'feature_definitions',
        'subscription_plan_features', 'lookup_lists', 'cognito_identity_links',
        'question_correct_options'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        PERFORM app.recreate_trigger(
            'trg_' || v_table || '_updated_at', v_table,
            'BEFORE', 'INSERT OR UPDATE', 'ROW', 'app.tg_set_updated_at'
        );
    END LOOP;
END
$$;

-- #############################################################################
-- PART 2 - TENANT IMMUTABILITY
-- #############################################################################
-- Applied to every table that carries tenant_id and permits UPDATE.
-- #############################################################################

DO $$
DECLARE
    v_table text;
BEGIN
    FOR v_table IN
        SELECT c.relname
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id'
                             AND a.attnum > 0 AND NOT a.attisdropped
         WHERE n.nspname = 'rms'
           AND c.relkind = 'r'
           AND c.relname <> 'tenants'
    LOOP
        PERFORM app.recreate_trigger(
            'trg_' || v_table || '_tenant_immutable', v_table,
            'BEFORE', 'UPDATE', 'ROW', 'app.tg_prevent_tenant_change'
        );
    END LOOP;
END
$$;

-- #############################################################################
-- PART 3 - SOFT DELETE COHERENCE
-- #############################################################################

DO $$
DECLARE
    v_table text;
BEGIN
    FOR v_table IN
        SELECT c.relname
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
          JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'is_deleted'
                             AND a.attnum > 0 AND NOT a.attisdropped
         WHERE n.nspname = 'rms'
           AND c.relkind = 'r'
    LOOP
        PERFORM app.recreate_trigger(
            'trg_' || v_table || '_soft_delete', v_table,
            'BEFORE', 'INSERT OR UPDATE', 'ROW', 'app.tg_enforce_soft_delete_fields'
        );
    END LOOP;
END
$$;

-- #############################################################################
-- PART 4 - IMMUTABLE / APPEND-ONLY TABLES
-- #############################################################################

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
        PERFORM app.recreate_trigger(
            'trg_' || v_table || '_immutable', v_table,
            'BEFORE', 'UPDATE OR DELETE', 'ROW', 'app.tg_block_mutation'
        );
    END LOOP;
END
$$;

-- -----------------------------------------------------------------------------
-- hiring_decisions: append-only, except the supersede flag maintained by trigger
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.tg_block_hiring_decision_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'rms.hiring_decisions is append-only; DELETE is not permitted'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.is_current IS NOT DISTINCT FROM OLD.is_current THEN
        RAISE EXCEPTION 'rms.hiring_decisions rows are immutable; record a superseding decision instead'
            USING ERRCODE = '42501';
    END IF;

    -- The supersede flag is the only field that may ever change.
    NEW.id                            := OLD.id;
    NEW.tenant_id                     := OLD.tenant_id;
    NEW.candidate_job_application_id  := OLD.candidate_job_application_id;
    NEW.interview_id                  := OLD.interview_id;
    NEW.decision                      := OLD.decision;
    NEW.decision_stage                := OLD.decision_stage;
    NEW.decided_by                    := OLD.decided_by;
    NEW.decided_at                    := OLD.decided_at;
    NEW.decision_comment              := OLD.decision_comment;
    NEW.supersedes_decision_id        := OLD.supersedes_decision_id;
    NEW.created_at                    := OLD.created_at;
    NEW.created_by                    := OLD.created_by;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_hiring_decisions_immutable ON rms.hiring_decisions;
CREATE TRIGGER trg_hiring_decisions_immutable
    BEFORE UPDATE OR DELETE ON rms.hiring_decisions
    FOR EACH ROW EXECUTE FUNCTION app.tg_block_hiring_decision_mutation();

DROP TRIGGER IF EXISTS trg_hiring_decisions_current ON rms.hiring_decisions;
CREATE TRIGGER trg_hiring_decisions_current
    AFTER INSERT ON rms.hiring_decisions
    FOR EACH ROW EXECUTE FUNCTION app.tg_enforce_current_hiring_decision();

-- #############################################################################
-- PART 5 - SEARCH VECTORS
-- #############################################################################

DROP TRIGGER IF EXISTS trg_candidates_search_vector ON rms.candidates;
CREATE TRIGGER trg_candidates_search_vector
    BEFORE INSERT OR UPDATE OF first_name, middle_name, last_name, email,
                               current_company, current_position, preferred_locations
    ON rms.candidates
    FOR EACH ROW EXECUTE FUNCTION app.tg_candidates_search_vector();

DROP TRIGGER IF EXISTS trg_jobs_search_vector ON rms.job_requirements;
CREATE TRIGGER trg_jobs_search_vector
    BEFORE INSERT OR UPDATE OF job_title, job_reference_number, department,
                               description, responsibilities
    ON rms.job_requirements
    FOR EACH ROW EXECUTE FUNCTION app.tg_jobs_search_vector();

DROP TRIGGER IF EXISTS trg_questions_search_vector ON rms.question_bank;
CREATE TRIGGER trg_questions_search_vector
    BEFORE INSERT OR UPDATE OF question_text, question_code, category, tags
    ON rms.question_bank
    FOR EACH ROW EXECUTE FUNCTION app.tg_questions_search_vector();

-- #############################################################################
-- PART 6 - QUESTION SET VERSIONING RULES
-- #############################################################################

DROP TRIGGER IF EXISTS trg_qsv_published_immutable ON rms.question_set_versions;
CREATE TRIGGER trg_qsv_published_immutable
    BEFORE UPDATE OR DELETE ON rms.question_set_versions
    FOR EACH ROW EXECUTE FUNCTION app.tg_block_published_version_change();

DROP TRIGGER IF EXISTS trg_qsq_published_immutable ON rms.question_set_questions;
CREATE TRIGGER trg_qsq_published_immutable
    BEFORE INSERT OR UPDATE OR DELETE ON rms.question_set_questions
    FOR EACH ROW EXECUTE FUNCTION app.tg_block_published_set_questions();

DROP TRIGGER IF EXISTS trg_qsq_recalc_totals ON rms.question_set_questions;
CREATE TRIGGER trg_qsq_recalc_totals
    AFTER INSERT OR UPDATE OR DELETE ON rms.question_set_questions
    FOR EACH ROW EXECUTE FUNCTION app.tg_recalc_question_set_totals();

-- #############################################################################
-- PART 7 - ANSWER KEY INTEGRITY
-- #############################################################################

DROP TRIGGER IF EXISTS trg_qco_validate ON rms.question_correct_options;
CREATE TRIGGER trg_qco_validate
    AFTER INSERT OR UPDATE OR DELETE ON rms.question_correct_options
    FOR EACH ROW EXECUTE FUNCTION app.tg_enforce_single_correct_option();

-- #############################################################################
-- PART 8 - VERIFICATION
-- #############################################################################

DO $$
DECLARE
    v_missing text;
BEGIN
    SELECT string_agg(c.relname, ', ')
      INTO v_missing
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'tenant_id'
                         AND a.attnum > 0 AND NOT a.attisdropped
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND c.relname <> 'tenants'
       AND NOT EXISTS (
            SELECT 1 FROM pg_trigger t
             WHERE t.tgrelid = c.oid
               AND NOT t.tgisinternal
               AND t.tgname = 'trg_' || c.relname || '_tenant_immutable'
       );

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'Tables missing the tenant immutability trigger: %', v_missing;
    END IF;

    RAISE NOTICE 'Triggers installed successfully.';
END
$$;
