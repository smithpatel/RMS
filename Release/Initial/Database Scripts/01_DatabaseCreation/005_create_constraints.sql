-- =============================================================================
-- 005_create_constraints.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Primary keys for append-only tables, all foreign keys, check
--                constraints and non-partial unique constraints.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes (every ALTER is wrapped in an existence check)
--
-- Cross-tenant reference protection
-- ---------------------------------
-- Every tenant-owned parent table carries UNIQUE (tenant_id, id), and every
-- tenant-owned child references its parent through a COMPOSITE foreign key on
-- (tenant_id, parent_id). The database therefore makes it structurally
-- impossible for tenant A to reference a row belonging to tenant B - even if an
-- application-layer check is ever missed.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

-- -----------------------------------------------------------------------------
-- Helper: add a constraint only when it does not already exist
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.add_constraint_if_absent(
    p_schema      text,
    p_table       text,
    p_constraint  text,
    p_definition  text
) RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_constraint c
          JOIN pg_class      t ON t.oid = c.conrelid
          JOIN pg_namespace  n ON n.oid = t.relnamespace
         WHERE n.nspname = p_schema
           AND t.relname = p_table
           AND c.conname = p_constraint
    ) THEN
        EXECUTE format('ALTER TABLE %I.%I ADD CONSTRAINT %I %s',
                       p_schema, p_table, p_constraint, p_definition);
    END IF;
END;
$$;

-- #############################################################################
-- PART 1 - PRIMARY KEYS FOR APPEND-ONLY TABLES
-- #############################################################################

SELECT app.add_constraint_if_absent('rms', 'tenant_status_history',    'pk_tenant_status_history',    'PRIMARY KEY (id)');
SELECT app.add_constraint_if_absent('rms', 'user_status_history',      'pk_user_status_history',      'PRIMARY KEY (id)');
SELECT app.add_constraint_if_absent('rms', 'password_reset_audit',     'pk_password_reset_audit',     'PRIMARY KEY (id)');
SELECT app.add_constraint_if_absent('rms', 'candidate_status_history', 'pk_candidate_status_history', 'PRIMARY KEY (id)');
SELECT app.add_constraint_if_absent('rms', 'interview_events',         'pk_interview_events',         'PRIMARY KEY (id)');
SELECT app.add_constraint_if_absent('rms', 'offer_status_history',     'pk_offer_status_history',     'PRIMARY KEY (id)');
SELECT app.add_constraint_if_absent('rms', 'email_delivery_events',    'pk_email_delivery_events',    'PRIMARY KEY (id)');
SELECT app.add_constraint_if_absent('rms', 'audit_logs',               'pk_audit_logs',               'PRIMARY KEY (id)');

-- #############################################################################
-- PART 2 - TENANT-SCOPED SURROGATE UNIQUENESS (composite FK targets)
-- #############################################################################

DO $$
DECLARE
    v_table text;
    v_tables text[] := ARRAY[
        'companies', 'company_settings', 'company_domains', 'company_branding',
        'users', 'user_tenant_memberships', 'user_roles',
        'subscriptions', 'tenant_feature_overrides', 'stripe_customers', 'stripe_subscriptions',
        'job_requirements', 'job_required_skills', 'job_recruiters', 'job_interview_panels',
        'job_hr_users', 'job_salary_permissions',
        'candidates', 'candidate_addresses', 'candidate_skills', 'candidate_documents',
        'candidate_job_applications',
        'question_bank', 'question_options', 'question_correct_options',
        'question_sets', 'question_set_versions', 'question_set_questions',
        'interviews', 'interview_access_tokens', 'interview_sessions',
        'interview_questions', 'interview_answers', 'interview_answer_options',
        'interview_video_responses',
        'candidate_evaluations', 'question_evaluations', 'hiring_decisions',
        'offer_letter_templates', 'offer_letters',
        'file_assets', 'notifications'
    ];
BEGIN
    FOREACH v_table IN ARRAY v_tables LOOP
        PERFORM app.add_constraint_if_absent(
            'rms', v_table, 'uq_' || v_table || '_tenant_scope', 'UNIQUE (tenant_id, id)'
        );
    END LOOP;
END
$$;

-- #############################################################################
-- PART 3 - FOREIGN KEYS
-- #############################################################################

-- --- Section A: platform and tenancy ----------------------------------------
SELECT app.add_constraint_if_absent('rms', 'tenant_status_history', 'fk_tenant_status_history_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'companies', 'fk_companies_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'company_settings', 'fk_company_settings_company',
    'FOREIGN KEY (tenant_id, company_id) REFERENCES rms.companies (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'company_settings', 'fk_company_settings_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'company_domains', 'fk_company_domains_company',
    'FOREIGN KEY (tenant_id, company_id) REFERENCES rms.companies (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'company_branding', 'fk_company_branding_company',
    'FOREIGN KEY (tenant_id, company_id) REFERENCES rms.companies (tenant_id, id) ON DELETE CASCADE');

-- --- Section B: identity and authorization ----------------------------------
SELECT app.add_constraint_if_absent('rms', 'users', 'fk_users_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'user_tenant_memberships', 'fk_utm_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'user_tenant_memberships', 'fk_utm_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'cognito_identity_links', 'fk_cil_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'cognito_identity_links', 'fk_cil_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'role_permissions', 'fk_role_permissions_role',
    'FOREIGN KEY (role_id) REFERENCES rms.roles (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'role_permissions', 'fk_role_permissions_permission',
    'FOREIGN KEY (permission_id) REFERENCES rms.permissions (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'user_roles', 'fk_user_roles_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'user_roles', 'fk_user_roles_role',
    'FOREIGN KEY (role_id) REFERENCES rms.roles (id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'user_status_history', 'fk_ush_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'password_reset_audit', 'fk_pra_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');

-- --- Section C: subscriptions and entitlements ------------------------------
SELECT app.add_constraint_if_absent('rms', 'subscription_plan_features', 'fk_spf_plan',
    'FOREIGN KEY (subscription_plan_id) REFERENCES rms.subscription_plans (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'subscription_plan_features', 'fk_spf_feature',
    'FOREIGN KEY (feature_definition_id) REFERENCES rms.feature_definitions (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'subscriptions', 'fk_subscriptions_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'subscriptions', 'fk_subscriptions_plan',
    'FOREIGN KEY (subscription_plan_id) REFERENCES rms.subscription_plans (id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'tenant_feature_overrides', 'fk_tfo_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'tenant_feature_overrides', 'fk_tfo_feature',
    'FOREIGN KEY (feature_definition_id) REFERENCES rms.feature_definitions (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'entitlement_usage', 'fk_eu_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'entitlement_usage', 'fk_eu_feature',
    'FOREIGN KEY (feature_definition_id) REFERENCES rms.feature_definitions (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'stripe_customers', 'fk_sc_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'stripe_subscriptions', 'fk_ss_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'stripe_subscriptions', 'fk_ss_subscription',
    'FOREIGN KEY (tenant_id, subscription_id) REFERENCES rms.subscriptions (tenant_id, id) ON DELETE SET NULL');

-- --- Section D: reference data ----------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'lookup_entries', 'fk_lookup_entries_list',
    'FOREIGN KEY (lookup_list_id) REFERENCES rms.lookup_lists (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'lookup_entries', 'fk_lookup_entries_parent',
    'FOREIGN KEY (parent_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'lookup_entries', 'fk_lookup_entries_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

-- --- Section E: recruitment --------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'fk_jobs_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'fk_jobs_technology',
    'FOREIGN KEY (technology_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'fk_jobs_experience_level',
    'FOREIGN KEY (experience_level_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'fk_jobs_hiring_manager',
    'FOREIGN KEY (tenant_id, hiring_manager_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'job_required_skills', 'fk_jrs_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'job_recruiters', 'fk_jr_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'job_recruiters', 'fk_jr_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'job_interview_panels', 'fk_jip_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'job_interview_panels', 'fk_jip_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'job_hr_users', 'fk_jhu_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'job_hr_users', 'fk_jhu_user',
    'FOREIGN KEY (tenant_id, user_id) REFERENCES rms.users (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'job_salary_permissions', 'fk_jsp_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'candidates', 'fk_candidates_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidates', 'fk_candidates_notice_period',
    'FOREIGN KEY (notice_period_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'candidates', 'fk_candidates_owner',
    'FOREIGN KEY (tenant_id, owner_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'candidates', 'fk_candidates_referrer',
    'FOREIGN KEY (tenant_id, referred_by_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'candidates', 'fk_candidates_portal_user',
    'FOREIGN KEY (tenant_id, portal_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'candidate_addresses', 'fk_ca_candidate',
    'FOREIGN KEY (tenant_id, candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'candidate_skills', 'fk_cs_candidate',
    'FOREIGN KEY (tenant_id, candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidate_skills', 'fk_cs_technology',
    'FOREIGN KEY (technology_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'candidate_documents', 'fk_cd_candidate',
    'FOREIGN KEY (tenant_id, candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidate_documents', 'fk_cd_file',
    'FOREIGN KEY (tenant_id, file_asset_id) REFERENCES rms.file_assets (tenant_id, id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'fk_cja_candidate',
    'FOREIGN KEY (tenant_id, candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'fk_cja_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'fk_cja_recruiter',
    'FOREIGN KEY (tenant_id, assigned_recruiter_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'fk_cja_hr',
    'FOREIGN KEY (tenant_id, assigned_hr_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'candidate_status_history', 'fk_csh_candidate',
    'FOREIGN KEY (tenant_id, candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidate_status_history', 'fk_csh_application',
    'FOREIGN KEY (tenant_id, candidate_job_application_id) REFERENCES rms.candidate_job_applications (tenant_id, id) ON DELETE CASCADE');

-- --- Section F: questions and assessments ------------------------------------
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'fk_qb_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'fk_qb_technology',
    'FOREIGN KEY (technology_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'question_options', 'fk_qo_question',
    'FOREIGN KEY (tenant_id, question_id) REFERENCES rms.question_bank (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'question_correct_options', 'fk_qco_question',
    'FOREIGN KEY (tenant_id, question_id) REFERENCES rms.question_bank (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'question_correct_options', 'fk_qco_option',
    'FOREIGN KEY (tenant_id, question_option_id) REFERENCES rms.question_options (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'question_sets', 'fk_qs_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'question_sets', 'fk_qs_technology',
    'FOREIGN KEY (technology_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'question_sets', 'fk_qs_experience_level',
    'FOREIGN KEY (experience_level_entry_id) REFERENCES rms.lookup_entries (id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'question_sets', 'fk_qs_cloned_from',
    'FOREIGN KEY (tenant_id, cloned_from_set_id) REFERENCES rms.question_sets (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'question_set_versions', 'fk_qsv_set',
    'FOREIGN KEY (tenant_id, question_set_id) REFERENCES rms.question_sets (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'question_sets', 'fk_qs_current_version',
    'FOREIGN KEY (tenant_id, current_version_id) REFERENCES rms.question_set_versions (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'question_set_questions', 'fk_qsq_version',
    'FOREIGN KEY (tenant_id, question_set_version_id) REFERENCES rms.question_set_versions (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'question_set_questions', 'fk_qsq_question',
    'FOREIGN KEY (tenant_id, question_id) REFERENCES rms.question_bank (tenant_id, id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'fk_jobs_default_question_set_version',
    'FOREIGN KEY (tenant_id, default_question_set_version_id) REFERENCES rms.question_set_versions (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'interviews', 'fk_interviews_application',
    'FOREIGN KEY (tenant_id, candidate_job_application_id) REFERENCES rms.candidate_job_applications (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interviews', 'fk_interviews_candidate',
    'FOREIGN KEY (tenant_id, candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interviews', 'fk_interviews_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interviews', 'fk_interviews_question_set_version',
    'FOREIGN KEY (tenant_id, question_set_version_id) REFERENCES rms.question_set_versions (tenant_id, id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'interview_access_tokens', 'fk_iat_interview',
    'FOREIGN KEY (tenant_id, interview_id) REFERENCES rms.interviews (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interview_access_tokens', 'fk_iat_superseded_by',
    'FOREIGN KEY (tenant_id, superseded_by_token_id) REFERENCES rms.interview_access_tokens (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'interview_sessions', 'fk_is_interview',
    'FOREIGN KEY (tenant_id, interview_id) REFERENCES rms.interviews (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interview_sessions', 'fk_is_token',
    'FOREIGN KEY (tenant_id, interview_access_token_id) REFERENCES rms.interview_access_tokens (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'fk_iq_interview',
    'FOREIGN KEY (tenant_id, interview_id) REFERENCES rms.interviews (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'fk_iq_source_question',
    'FOREIGN KEY (tenant_id, source_question_id) REFERENCES rms.question_bank (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'interview_answers', 'fk_ia_interview',
    'FOREIGN KEY (tenant_id, interview_id) REFERENCES rms.interviews (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interview_answers', 'fk_ia_question',
    'FOREIGN KEY (tenant_id, interview_question_id) REFERENCES rms.interview_questions (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interview_answers', 'fk_ia_session',
    'FOREIGN KEY (tenant_id, interview_session_id) REFERENCES rms.interview_sessions (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'interview_answer_options', 'fk_iao_answer',
    'FOREIGN KEY (tenant_id, interview_answer_id) REFERENCES rms.interview_answers (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'interview_video_responses', 'fk_ivr_answer',
    'FOREIGN KEY (tenant_id, interview_answer_id) REFERENCES rms.interview_answers (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interview_video_responses', 'fk_ivr_file',
    'FOREIGN KEY (tenant_id, file_asset_id) REFERENCES rms.file_assets (tenant_id, id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'interview_events', 'fk_ie_interview',
    'FOREIGN KEY (tenant_id, interview_id) REFERENCES rms.interviews (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'interview_events', 'fk_ie_session',
    'FOREIGN KEY (tenant_id, interview_session_id) REFERENCES rms.interview_sessions (tenant_id, id) ON DELETE SET NULL');

-- --- Section G: evaluation ----------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'fk_ce_interview',
    'FOREIGN KEY (tenant_id, interview_id) REFERENCES rms.interviews (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'fk_ce_application',
    'FOREIGN KEY (tenant_id, candidate_job_application_id) REFERENCES rms.candidate_job_applications (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'fk_ce_evaluator',
    'FOREIGN KEY (tenant_id, evaluator_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE RESTRICT');

SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'fk_qe_evaluation',
    'FOREIGN KEY (tenant_id, candidate_evaluation_id) REFERENCES rms.candidate_evaluations (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'fk_qe_answer',
    'FOREIGN KEY (tenant_id, interview_answer_id) REFERENCES rms.interview_answers (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'fk_qe_question',
    'FOREIGN KEY (tenant_id, interview_question_id) REFERENCES rms.interview_questions (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'hiring_decisions', 'fk_hd_application',
    'FOREIGN KEY (tenant_id, candidate_job_application_id) REFERENCES rms.candidate_job_applications (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'hiring_decisions', 'fk_hd_interview',
    'FOREIGN KEY (tenant_id, interview_id) REFERENCES rms.interviews (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'hiring_decisions', 'fk_hd_decider',
    'FOREIGN KEY (tenant_id, decided_by) REFERENCES rms.users (tenant_id, id) ON DELETE RESTRICT');
SELECT app.add_constraint_if_absent('rms', 'hiring_decisions', 'fk_hd_supersedes',
    'FOREIGN KEY (tenant_id, supersedes_decision_id) REFERENCES rms.hiring_decisions (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'evaluator_comments', 'fk_ec_author',
    'FOREIGN KEY (tenant_id, author_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE RESTRICT');
SELECT app.add_constraint_if_absent('rms', 'evaluator_comments', 'fk_ec_application',
    'FOREIGN KEY (tenant_id, candidate_job_application_id) REFERENCES rms.candidate_job_applications (tenant_id, id) ON DELETE CASCADE');

-- --- Section H: offers --------------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'offer_letter_templates', 'fk_olt_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'fk_ol_application',
    'FOREIGN KEY (tenant_id, candidate_job_application_id) REFERENCES rms.candidate_job_applications (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'fk_ol_candidate',
    'FOREIGN KEY (tenant_id, candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'fk_ol_job',
    'FOREIGN KEY (tenant_id, job_requirement_id) REFERENCES rms.job_requirements (tenant_id, id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'fk_ol_template',
    'FOREIGN KEY (tenant_id, offer_letter_template_id) REFERENCES rms.offer_letter_templates (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'fk_ol_pdf',
    'FOREIGN KEY (tenant_id, pdf_file_asset_id) REFERENCES rms.file_assets (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'offer_status_history', 'fk_osh_offer',
    'FOREIGN KEY (tenant_id, offer_letter_id) REFERENCES rms.offer_letters (tenant_id, id) ON DELETE CASCADE');

-- --- Section I: supporting ----------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'file_assets', 'fk_fa_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'companies', 'fk_companies_logo',
    'FOREIGN KEY (tenant_id, logo_file_asset_id) REFERENCES rms.file_assets (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'company_branding', 'fk_cb_logo',
    'FOREIGN KEY (tenant_id, logo_file_asset_id) REFERENCES rms.file_assets (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'users', 'fk_users_avatar',
    'FOREIGN KEY (tenant_id, avatar_file_asset_id) REFERENCES rms.file_assets (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'candidates', 'fk_candidates_resume',
    'FOREIGN KEY (tenant_id, resume_file_asset_id) REFERENCES rms.file_assets (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'notification_templates', 'fk_nt_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'notifications', 'fk_notifications_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');
SELECT app.add_constraint_if_absent('rms', 'notifications', 'fk_notifications_user',
    'FOREIGN KEY (tenant_id, recipient_user_id) REFERENCES rms.users (tenant_id, id) ON DELETE SET NULL');
SELECT app.add_constraint_if_absent('rms', 'notifications', 'fk_notifications_candidate',
    'FOREIGN KEY (tenant_id, recipient_candidate_id) REFERENCES rms.candidates (tenant_id, id) ON DELETE SET NULL');

SELECT app.add_constraint_if_absent('rms', 'email_delivery_events', 'fk_ede_notification',
    'FOREIGN KEY (tenant_id, notification_id) REFERENCES rms.notifications (tenant_id, id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'audit_logs', 'fk_audit_logs_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'outbox_events', 'fk_outbox_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

SELECT app.add_constraint_if_absent('rms', 'idempotency_keys', 'fk_ik_tenant',
    'FOREIGN KEY (tenant_id) REFERENCES rms.tenants (id) ON DELETE CASCADE');

-- #############################################################################
-- PART 4 - CHECK CONSTRAINTS
-- #############################################################################

-- --- Enumerated status values -------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'tenants', 'ck_tenants_type',
    $$CHECK (tenant_type IN ('PLATFORM', 'CUSTOMER'))$$);
SELECT app.add_constraint_if_absent('rms', 'tenants', 'ck_tenants_status',
    $$CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED', 'CANCELLED'))$$);

SELECT app.add_constraint_if_absent('rms', 'companies', 'ck_companies_status',
    $$CHECK (status IN ('ACTIVE', 'SUSPENDED', 'CLOSED'))$$);
SELECT app.add_constraint_if_absent('rms', 'companies', 'ck_companies_currency',
    $$CHECK (default_currency_code ~ '^[A-Z]{3}$')$$);
SELECT app.add_constraint_if_absent('rms', 'companies', 'ck_companies_country',
    $$CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$')$$);
SELECT app.add_constraint_if_absent('rms', 'companies', 'ck_companies_contact_email',
    $$CHECK (primary_contact_email IS NULL OR primary_contact_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')$$);

SELECT app.add_constraint_if_absent('rms', 'company_settings', 'ck_cs_link_ttl',
    $$CHECK (interview_link_ttl_hours BETWEEN 1 AND 720)$$);
SELECT app.add_constraint_if_absent('rms', 'company_settings', 'ck_cs_navigation_mode',
    $$CHECK (interview_navigation_mode IN ('ONE_AT_A_TIME', 'FREE_NAVIGATION', 'SECTION_WISE'))$$);
SELECT app.add_constraint_if_absent('rms', 'company_settings', 'ck_cs_rating_type',
    $$CHECK (default_rating_type IN ('CORRECT_INCORRECT', 'ONE_TO_FIVE'))$$);
SELECT app.add_constraint_if_absent('rms', 'company_settings', 'ck_cs_autosave',
    $$CHECK (auto_save_interval_seconds BETWEEN 5 AND 300)$$);
SELECT app.add_constraint_if_absent('rms', 'company_settings', 'ck_cs_retention',
    $$CHECK (candidate_data_retention_days > 0 AND video_retention_days > 0)$$);

SELECT app.add_constraint_if_absent('rms', 'users', 'ck_users_email_format',
    $$CHECK (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')$$);
SELECT app.add_constraint_if_absent('rms', 'users', 'ck_users_type',
    $$CHECK (user_type IN ('EMPLOYEE', 'CANDIDATE', 'SERVICE'))$$);
SELECT app.add_constraint_if_absent('rms', 'users', 'ck_users_status',
    $$CHECK (status IN ('INVITED', 'ACTIVE', 'DISABLED', 'LOCKED', 'ARCHIVED'))$$);

SELECT app.add_constraint_if_absent('rms', 'user_tenant_memberships', 'ck_utm_status',
    $$CHECK (membership_status IN ('ACTIVE', 'SUSPENDED', 'REVOKED'))$$);

SELECT app.add_constraint_if_absent('rms', 'roles', 'ck_roles_code',
    $$CHECK (role_code IN ('SUPER_ADMIN', 'COMPANY_ADMIN', 'RECRUITER', 'INTERVIEW_PANEL', 'HR', 'CANDIDATE'))$$);
SELECT app.add_constraint_if_absent('rms', 'roles', 'ck_roles_scope',
    $$CHECK (scope IN ('PLATFORM', 'TENANT'))$$);

SELECT app.add_constraint_if_absent('rms', 'permissions', 'ck_permissions_code_format',
    $$CHECK (permission_code ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$')$$);

SELECT app.add_constraint_if_absent('rms', 'password_reset_audit', 'ck_pra_channel',
    $$CHECK (initiation_channel IN ('SELF_SERVICE', 'ADMIN_INITIATED', 'SYSTEM'))$$);
SELECT app.add_constraint_if_absent('rms', 'password_reset_audit', 'ck_pra_outcome',
    $$CHECK (cognito_outcome IN ('REQUESTED', 'DELIVERED', 'FAILED', 'THROTTLED'))$$);

-- --- Subscriptions and entitlements ------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'subscription_plans', 'ck_sp_code',
    $$CHECK (plan_code IN ('TRIAL', 'STARTER', 'PROFESSIONAL', 'ENTERPRISE'))$$);
SELECT app.add_constraint_if_absent('rms', 'subscription_plans', 'ck_sp_interval',
    $$CHECK (billing_interval IN ('MONTH', 'YEAR', 'ONE_TIME'))$$);
SELECT app.add_constraint_if_absent('rms', 'subscription_plans', 'ck_sp_price',
    $$CHECK (price_amount >= 0)$$);
SELECT app.add_constraint_if_absent('rms', 'subscription_plans', 'ck_sp_trial_days',
    $$CHECK (trial_period_days >= 0 AND trial_period_days <= 365)$$);

SELECT app.add_constraint_if_absent('rms', 'feature_definitions', 'ck_fd_value_type',
    $$CHECK (value_type IN ('BOOLEAN', 'INTEGER', 'STRING'))$$);
SELECT app.add_constraint_if_absent('rms', 'feature_definitions', 'ck_fd_reset_period',
    $$CHECK (reset_period IS NULL OR reset_period IN ('DAY', 'MONTH', 'YEAR'))$$);
SELECT app.add_constraint_if_absent('rms', 'feature_definitions', 'ck_fd_metered_needs_period',
    $$CHECK (is_metered = FALSE OR reset_period IS NOT NULL)$$);

SELECT app.add_constraint_if_absent('rms', 'subscriptions', 'ck_subscriptions_status',
    $$CHECK (status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'GRACE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'))$$);
SELECT app.add_constraint_if_absent('rms', 'subscriptions', 'ck_subscriptions_source',
    $$CHECK (source IN ('MANUAL', 'STRIPE'))$$);
SELECT app.add_constraint_if_absent('rms', 'subscriptions', 'ck_subscriptions_period',
    $$CHECK (current_period_end IS NULL OR current_period_end > current_period_start)$$);

SELECT app.add_constraint_if_absent('rms', 'tenant_feature_overrides', 'ck_tfo_window',
    $$CHECK (effective_until IS NULL OR effective_until > effective_from)$$);

SELECT app.add_constraint_if_absent('rms', 'entitlement_usage', 'ck_eu_period',
    $$CHECK (period_end > period_start)$$);
SELECT app.add_constraint_if_absent('rms', 'entitlement_usage', 'ck_eu_quantity',
    $$CHECK (used_quantity >= 0 AND (limit_quantity IS NULL OR limit_quantity >= 0))$$);

SELECT app.add_constraint_if_absent('rms', 'stripe_webhook_events', 'ck_swe_status',
    $$CHECK (processing_status IN ('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'IGNORED'))$$);

-- --- Reference data -----------------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'lookup_lists', 'ck_ll_code_format',
    $$CHECK (list_code ~ '^[A-Z][A-Z0-9_]*$')$$);
SELECT app.add_constraint_if_absent('rms', 'lookup_entries', 'ck_le_code_format',
    $$CHECK (entry_code ~ '^[A-Z0-9][A-Z0-9_.+#-]*$')$$);
SELECT app.add_constraint_if_absent('rms', 'lookup_entries', 'ck_le_system_is_global',
    $$CHECK ((is_system = TRUE AND tenant_id IS NULL) OR is_system = FALSE)$$);

-- --- Jobs ---------------------------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_salary_range',
    $$CHECK (min_salary IS NULL OR max_salary IS NULL OR min_salary <= max_salary)$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_salary_non_negative',
    $$CHECK ((min_salary IS NULL OR min_salary >= 0) AND (max_salary IS NULL OR max_salary >= 0))$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_salary_currency_present',
    $$CHECK ((min_salary IS NULL AND max_salary IS NULL) OR salary_currency_code IS NOT NULL)$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_experience_range',
    $$CHECK (max_experience_years IS NULL OR min_experience_years <= max_experience_years)$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_experience_bounds',
    $$CHECK (min_experience_years >= 0 AND min_experience_years <= 60
             AND (max_experience_years IS NULL OR (max_experience_years >= 0 AND max_experience_years <= 60)))$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_positions',
    $$CHECK (number_of_positions >= 1 AND positions_filled >= 0 AND positions_filled <= number_of_positions)$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_dates',
    $$CHECK (closing_date IS NULL OR opening_date IS NULL OR closing_date >= opening_date)$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_work_mode',
    $$CHECK (work_mode IN ('OFFICE', 'REMOTE', 'HYBRID'))$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_employment_type',
    $$CHECK (employment_type IN ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP', 'TEMPORARY'))$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_status',
    $$CHECK (job_status IN ('DRAFT', 'OPEN', 'ON_HOLD', 'CLOSED', 'CANCELLED', 'FILLED'))$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_salary_period',
    $$CHECK (salary_period IN ('ANNUAL', 'MONTHLY', 'HOURLY'))$$);
SELECT app.add_constraint_if_absent('rms', 'job_requirements', 'ck_jobs_currency_format',
    $$CHECK (salary_currency_code IS NULL OR salary_currency_code ~ '^[A-Z]{3}$')$$);

SELECT app.add_constraint_if_absent('rms', 'job_required_skills', 'ck_jrs_min_years',
    $$CHECK (min_years IS NULL OR (min_years >= 0 AND min_years <= 60))$$);
SELECT app.add_constraint_if_absent('rms', 'job_required_skills', 'ck_jrs_weight',
    $$CHECK (weight BETWEEN 1 AND 10)$$);

SELECT app.add_constraint_if_absent('rms', 'job_interview_panels', 'ck_jip_round',
    $$CHECK (panel_round BETWEEN 1 AND 20)$$);

SELECT app.add_constraint_if_absent('rms', 'job_salary_permissions', 'ck_jsp_panel_update_requires_view',
    $$CHECK (panel_can_update_salary = FALSE OR panel_can_view_salary = TRUE)$$);
SELECT app.add_constraint_if_absent('rms', 'job_salary_permissions', 'ck_jsp_hr_update_requires_view',
    $$CHECK (hr_can_update_salary = FALSE OR hr_can_view_salary = TRUE)$$);
SELECT app.add_constraint_if_absent('rms', 'job_salary_permissions', 'ck_jsp_recruiter_update_requires_view',
    $$CHECK (recruiter_can_update_salary = FALSE OR recruiter_can_view_salary = TRUE)$$);

-- --- Candidates ---------------------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_email_format',
    $$CHECK (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')$$);
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_mobile_digits',
    $$CHECK (length(regexp_replace(mobile_number, '[^0-9]', '', 'g')) BETWEEN 7 AND 15)$$);
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_ctc',
    $$CHECK ((current_ctc IS NULL OR current_ctc >= 0) AND (expected_ctc IS NULL OR expected_ctc >= 0))$$);
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_ctc_currency',
    $$CHECK ((current_ctc IS NULL AND expected_ctc IS NULL) OR ctc_currency_code IS NOT NULL)$$);
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_experience',
    $$CHECK (total_experience_years >= 0 AND total_experience_years <= 60
             AND relevant_experience_years >= 0
             AND relevant_experience_years <= total_experience_years)$$);
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_notice_days',
    $$CHECK (notice_period_days IS NULL OR notice_period_days BETWEEN 0 AND 365)$$);
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_status',
    $$CHECK (candidate_status IN ('NEW', 'SCREENING', 'ACTIVE', 'ON_HOLD', 'HIRED', 'REJECTED', 'WITHDRAWN', 'BLACKLISTED'))$$);
SELECT app.add_constraint_if_absent('rms', 'candidates', 'ck_candidates_consent',
    $$CHECK (consent_given = FALSE OR consent_given_at IS NOT NULL)$$);

SELECT app.add_constraint_if_absent('rms', 'candidate_addresses', 'ck_ca_type',
    $$CHECK (address_type IN ('CURRENT', 'PERMANENT', 'MAILING'))$$);

SELECT app.add_constraint_if_absent('rms', 'candidate_skills', 'ck_cskills_experience',
    $$CHECK (experience_years IS NULL OR (experience_years >= 0 AND experience_years <= 60))$$);
SELECT app.add_constraint_if_absent('rms', 'candidate_skills', 'ck_cskills_proficiency',
    $$CHECK (proficiency_level IS NULL OR proficiency_level IN ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'))$$);

SELECT app.add_constraint_if_absent('rms', 'candidate_documents', 'ck_cd_type',
    $$CHECK (document_type IN ('RESUME', 'COVER_LETTER', 'CERTIFICATE', 'ID_PROOF', 'PAYSLIP', 'OFFER_LETTER', 'OTHER'))$$);

SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'ck_cja_status',
    $$CHECK (application_status IN ('APPLIED', 'SCREENING', 'SHORTLISTED', 'ASSESSMENT_SENT', 'ASSESSMENT_IN_PROGRESS',
                                    'ASSESSMENT_COMPLETED', 'UNDER_REVIEW', 'INTERVIEW_SCHEDULED', 'SELECTED',
                                    'OFFER_SENT', 'OFFER_ACCEPTED', 'OFFER_DECLINED', 'HIRED',
                                    'REJECTED', 'WITHDRAWN', 'ON_HOLD'))$$);
SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'ck_cja_stage',
    $$CHECK (current_stage IN ('SCREENING', 'ASSESSMENT', 'TECHNICAL_REVIEW', 'PANEL_INTERVIEW', 'HR_REVIEW', 'OFFER', 'ONBOARDING', 'CLOSED'))$$);
SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'ck_cja_attempt',
    $$CHECK (attempt_number >= 1)$$);
SELECT app.add_constraint_if_absent('rms', 'candidate_job_applications', 'ck_cja_offered_ctc',
    $$CHECK (offered_ctc IS NULL OR offered_ctc >= 0)$$);

-- --- Questions and assessments -------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_type',
    $$CHECK (question_type IN ('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'DESCRIPTIVE', 'VIDEO_RECORDING'))$$);
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_rating_type',
    $$CHECK (rating_type IN ('CORRECT_INCORRECT', 'ONE_TO_FIVE'))$$);
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_difficulty',
    $$CHECK (difficulty_level IN ('EASY', 'MEDIUM', 'HARD', 'EXPERT'))$$);
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_max_score',
    $$CHECK (max_score > 0 AND max_score <= 100)$$);
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_timer',
    $$CHECK (timer_seconds IS NULL OR timer_seconds BETWEEN 10 AND 7200)$$);
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_video_seconds',
    $$CHECK (max_video_seconds IS NULL OR max_video_seconds BETWEEN 10 AND 900)$$);
-- Descriptive and video answers can never be auto-scored in this release.
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_auto_score_choice_only',
    $$CHECK (auto_scored = FALSE OR question_type IN ('SINGLE_CHOICE', 'MULTIPLE_CHOICE'))$$);
SELECT app.add_constraint_if_absent('rms', 'question_bank', 'ck_qb_auto_score_rating_type',
    $$CHECK (auto_scored = FALSE OR rating_type = 'CORRECT_INCORRECT')$$);

SELECT app.add_constraint_if_absent('rms', 'question_options', 'ck_qo_label',
    $$CHECK (btrim(option_label) <> '')$$);
SELECT app.add_constraint_if_absent('rms', 'question_options', 'ck_qo_order',
    $$CHECK (display_order >= 0)$$);

SELECT app.add_constraint_if_absent('rms', 'question_correct_options', 'ck_qco_weight',
    $$CHECK (score_weight > 0)$$);

SELECT app.add_constraint_if_absent('rms', 'question_sets', 'ck_qs_status',
    $$CHECK (status IN ('DRAFT', 'PUBLISHED', 'RETIRED'))$$);

SELECT app.add_constraint_if_absent('rms', 'question_set_versions', 'ck_qsv_status',
    $$CHECK (status IN ('DRAFT', 'PUBLISHED', 'RETIRED'))$$);
SELECT app.add_constraint_if_absent('rms', 'question_set_versions', 'ck_qsv_version_number',
    $$CHECK (version_number >= 1)$$);
SELECT app.add_constraint_if_absent('rms', 'question_set_versions', 'ck_qsv_scores',
    $$CHECK (total_score >= 0 AND total_questions >= 0
             AND (passing_score IS NULL OR (passing_score >= 0 AND passing_score <= total_score)))$$);
SELECT app.add_constraint_if_absent('rms', 'question_set_versions', 'ck_qsv_time_limit',
    $$CHECK (time_limit_minutes IS NULL OR time_limit_minutes BETWEEN 1 AND 600)$$);
SELECT app.add_constraint_if_absent('rms', 'question_set_versions', 'ck_qsv_navigation_mode',
    $$CHECK (navigation_mode IN ('ONE_AT_A_TIME', 'FREE_NAVIGATION', 'SECTION_WISE'))$$);
SELECT app.add_constraint_if_absent('rms', 'question_set_versions', 'ck_qsv_published_fields',
    $$CHECK (status <> 'PUBLISHED' OR (published_at IS NOT NULL AND total_questions > 0))$$);

SELECT app.add_constraint_if_absent('rms', 'question_set_questions', 'ck_qsq_points',
    $$CHECK (points > 0 AND points <= 100)$$);
SELECT app.add_constraint_if_absent('rms', 'question_set_questions', 'ck_qsq_order',
    $$CHECK (display_order >= 1)$$);
SELECT app.add_constraint_if_absent('rms', 'question_set_questions', 'ck_qsq_timer_override',
    $$CHECK (timer_seconds_override IS NULL OR timer_seconds_override BETWEEN 10 AND 7200)$$);

SELECT app.add_constraint_if_absent('rms', 'interviews', 'ck_interviews_status',
    $$CHECK (interview_status IN ('NOT_STARTED', 'INVITED', 'IN_PROGRESS', 'SUBMITTED', 'EVALUATED', 'EXPIRED', 'REVOKED', 'CANCELLED'))$$);
SELECT app.add_constraint_if_absent('rms', 'interviews', 'ck_interviews_type',
    $$CHECK (interview_type IN ('ONLINE_ASSESSMENT', 'VIDEO_INTERVIEW', 'PANEL_INTERVIEW', 'HR_INTERVIEW'))$$);
SELECT app.add_constraint_if_absent('rms', 'interviews', 'ck_interviews_round',
    $$CHECK (interview_round BETWEEN 1 AND 20)$$);
SELECT app.add_constraint_if_absent('rms', 'interviews', 'ck_interviews_scores',
    $$CHECK (total_possible_score >= 0
             AND (final_score IS NULL OR final_score >= 0)
             AND (score_percentage IS NULL OR (score_percentage >= 0 AND score_percentage <= 100)))$$);
SELECT app.add_constraint_if_absent('rms', 'interviews', 'ck_interviews_submission_order',
    $$CHECK (submitted_at IS NULL OR started_at IS NULL OR submitted_at >= started_at)$$);
SELECT app.add_constraint_if_absent('rms', 'interviews', 'ck_interviews_navigation_mode',
    $$CHECK (navigation_mode IN ('ONE_AT_A_TIME', 'FREE_NAVIGATION', 'SECTION_WISE'))$$);

SELECT app.add_constraint_if_absent('rms', 'interview_access_tokens', 'ck_iat_expiry',
    $$CHECK (expires_at > issued_at)$$);
SELECT app.add_constraint_if_absent('rms', 'interview_access_tokens', 'ck_iat_counts',
    $$CHECK (use_count >= 0 AND failed_attempt_count >= 0 AND (max_uses IS NULL OR max_uses >= 1))$$);
SELECT app.add_constraint_if_absent('rms', 'interview_access_tokens', 'ck_iat_hash_length',
    $$CHECK (length(token_hash) = 64 AND token_hash ~ '^[0-9a-f]+$')$$);
SELECT app.add_constraint_if_absent('rms', 'interview_access_tokens', 'ck_iat_revocation',
    $$CHECK (is_revoked = FALSE OR revoked_at IS NOT NULL)$$);

SELECT app.add_constraint_if_absent('rms', 'interview_sessions', 'ck_is_status',
    $$CHECK (session_status IN ('ACTIVE', 'PAUSED', 'COMPLETED', 'EXPIRED', 'ABANDONED', 'TERMINATED'))$$);
SELECT app.add_constraint_if_absent('rms', 'interview_sessions', 'ck_is_question_index',
    $$CHECK (current_question_index >= 0)$$);

SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'ck_iq_type',
    $$CHECK (question_type IN ('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'DESCRIPTIVE', 'VIDEO_RECORDING'))$$);
SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'ck_iq_rating_type',
    $$CHECK (rating_type IN ('CORRECT_INCORRECT', 'ONE_TO_FIVE'))$$);
SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'ck_iq_points',
    $$CHECK (points > 0 AND points <= 100)$$);
SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'ck_iq_order',
    $$CHECK (display_order >= 1)$$);
SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'ck_iq_options_is_array',
    $$CHECK (jsonb_typeof(options_snapshot) = 'array')$$);

SELECT app.add_constraint_if_absent('rms', 'interview_answers', 'ck_ia_status',
    $$CHECK (answer_status IN ('NOT_ANSWERED', 'DRAFT', 'ANSWERED', 'SKIPPED', 'TIMED_OUT'))$$);
SELECT app.add_constraint_if_absent('rms', 'interview_answers', 'ck_ia_time_spent',
    $$CHECK (time_spent_seconds >= 0)$$);
SELECT app.add_constraint_if_absent('rms', 'interview_answers', 'ck_ia_auto_score',
    $$CHECK (auto_score IS NULL OR auto_score >= 0)$$);

SELECT app.add_constraint_if_absent('rms', 'interview_video_responses', 'ck_ivr_duration',
    $$CHECK (duration_seconds IS NULL OR (duration_seconds >= 0 AND duration_seconds <= 3600))$$);
SELECT app.add_constraint_if_absent('rms', 'interview_video_responses', 'ck_ivr_status',
    $$CHECK (processing_status IN ('PENDING', 'UPLOADED', 'PROCESSING', 'READY', 'FAILED', 'REJECTED'))$$);

SELECT app.add_constraint_if_absent('rms', 'interview_events', 'ck_ie_severity',
    $$CHECK (event_severity IN ('INFO', 'WARN', 'SECURITY', 'ERROR'))$$);

-- --- Evaluation ----------------------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'ck_ce_status',
    $$CHECK (evaluation_status IN ('IN_PROGRESS', 'SUBMITTED', 'WITHDRAWN'))$$);
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'ck_ce_ratings_range',
    $$CHECK ((technical_rating     IS NULL OR technical_rating     BETWEEN 1 AND 5)
         AND (communication_rating IS NULL OR communication_rating BETWEEN 1 AND 5)
         AND (problem_solving_rating IS NULL OR problem_solving_rating BETWEEN 1 AND 5)
         AND (cultural_fit_rating  IS NULL OR cultural_fit_rating  BETWEEN 1 AND 5)
         AND (overall_rating       IS NULL OR overall_rating       BETWEEN 1 AND 5))$$);
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'ck_ce_recommendation',
    $$CHECK (recommendation IS NULL OR recommendation IN ('STRONG_HIRE', 'HIRE', 'NO_HIRE', 'STRONG_NO_HIRE', 'ON_HOLD'))$$);
-- A submitted evaluation must carry a decision and a mandatory comment.
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'ck_ce_submitted_requires_comment',
    $$CHECK (evaluation_status <> 'SUBMITTED'
             OR (recommendation IS NOT NULL
                 AND overall_rating IS NOT NULL
                 AND final_comments IS NOT NULL
                 AND btrim(final_comments) <> ''))$$);
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'ck_ce_salary',
    $$CHECK (recommended_salary IS NULL OR recommended_salary >= 0)$$);

SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'ck_qe_rating_type',
    $$CHECK (rating_type IN ('CORRECT_INCORRECT', 'ONE_TO_FIVE'))$$);
SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'ck_qe_rating_value_range',
    $$CHECK (rating_value IS NULL OR rating_value BETWEEN 1 AND 5)$$);
SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'ck_qe_rating_shape',
    $$CHECK ((rating_type = 'CORRECT_INCORRECT' AND rating_value IS NULL)
          OR (rating_type = 'ONE_TO_FIVE'       AND is_correct   IS NULL))$$);
SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'ck_qe_awarded_score',
    $$CHECK (awarded_score IS NULL OR awarded_score >= 0)$$);

SELECT app.add_constraint_if_absent('rms', 'hiring_decisions', 'ck_hd_decision',
    $$CHECK (decision IN ('APPROVED', 'REJECTED', 'ON_HOLD', 'FURTHER_INTERVIEW'))$$);
SELECT app.add_constraint_if_absent('rms', 'hiring_decisions', 'ck_hd_stage',
    $$CHECK (decision_stage IN ('SCREENING', 'TECHNICAL', 'PANEL', 'HR', 'FINAL'))$$);
SELECT app.add_constraint_if_absent('rms', 'hiring_decisions', 'ck_hd_comment_mandatory',
    $$CHECK (btrim(decision_comment) <> '')$$);

SELECT app.add_constraint_if_absent('rms', 'evaluator_comments', 'ck_ec_subject_type',
    $$CHECK (subject_type IN ('CANDIDATE', 'APPLICATION', 'INTERVIEW', 'ANSWER', 'EVALUATION', 'OFFER'))$$);
SELECT app.add_constraint_if_absent('rms', 'evaluator_comments', 'ck_ec_visibility',
    $$CHECK (visibility IN ('INTERNAL', 'HR_ONLY', 'ADMIN_ONLY'))$$);
SELECT app.add_constraint_if_absent('rms', 'evaluator_comments', 'ck_ec_text',
    $$CHECK (btrim(comment_text) <> '')$$);

-- --- Offers ---------------------------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'offer_letter_templates', 'ck_olt_engine',
    $$CHECK (template_engine IN ('HANDLEBARS', 'PLAIN'))$$);

SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'ck_ol_status',
    $$CHECK (offer_status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'VIEWED', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'WITHDRAWN'))$$);
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'ck_ol_amounts',
    $$CHECK (annual_ctc >= 0
         AND (fixed_component    IS NULL OR fixed_component    >= 0)
         AND (variable_component IS NULL OR variable_component >= 0)
         AND (joining_bonus      IS NULL OR joining_bonus      >= 0))$$);
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'ck_ol_components_within_ctc',
    $$CHECK (fixed_component IS NULL OR variable_component IS NULL
             OR (fixed_component + variable_component) <= annual_ctc)$$);
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'ck_ol_currency',
    $$CHECK (currency_code ~ '^[A-Z]{3}$')$$);
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'ck_ol_probation',
    $$CHECK (probation_months IS NULL OR probation_months BETWEEN 0 AND 24)$$);
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'ck_ol_sent_requires_pdf',
    $$CHECK (offer_status NOT IN ('SENT', 'VIEWED', 'ACCEPTED', 'DECLINED')
             OR (sent_at IS NOT NULL AND pdf_file_asset_id IS NOT NULL))$$);
SELECT app.add_constraint_if_absent('rms', 'offer_letters', 'ck_ol_onboarding_status',
    $$CHECK (onboarding_status IN ('NOT_STARTED', 'DOCUMENTS_PENDING', 'IN_PROGRESS', 'COMPLETED', 'ABANDONED'))$$);

-- --- Supporting -------------------------------------------------------------------
SELECT app.add_constraint_if_absent('rms', 'file_assets', 'ck_fa_category',
    $$CHECK (asset_category IN ('COMPANY_LOGO', 'USER_AVATAR', 'RESUME', 'CANDIDATE_DOCUMENT', 'VIDEO_ANSWER', 'OFFER_LETTER', 'EXPORT', 'OTHER'))$$);
SELECT app.add_constraint_if_absent('rms', 'file_assets', 'ck_fa_upload_status',
    $$CHECK (upload_status IN ('PENDING', 'UPLOADED', 'CONFIRMED', 'FAILED', 'QUARANTINED', 'DELETED'))$$);
SELECT app.add_constraint_if_absent('rms', 'file_assets', 'ck_fa_scan_status',
    $$CHECK (scan_status IN ('NOT_SCANNED', 'PENDING', 'CLEAN', 'INFECTED', 'SCAN_FAILED', 'SKIPPED'))$$);
SELECT app.add_constraint_if_absent('rms', 'file_assets', 'ck_fa_size',
    $$CHECK (size_bytes IS NULL OR size_bytes >= 0)$$);
-- Only company logos may ever be public.
SELECT app.add_constraint_if_absent('rms', 'file_assets', 'ck_fa_public_only_logo',
    $$CHECK (is_public = FALSE OR asset_category = 'COMPANY_LOGO')$$);
-- Object keys are always tenant-prefixed.
SELECT app.add_constraint_if_absent('rms', 'file_assets', 'ck_fa_tenant_prefixed_key',
    $$CHECK (object_key LIKE 'tenants/' || tenant_id::text || '/%')$$);

SELECT app.add_constraint_if_absent('rms', 'notification_templates', 'ck_nt_channel',
    $$CHECK (channel IN ('EMAIL', 'SMS', 'PUSH', 'IN_APP'))$$);

SELECT app.add_constraint_if_absent('rms', 'notifications', 'ck_notifications_channel',
    $$CHECK (channel IN ('EMAIL', 'SMS', 'PUSH', 'IN_APP'))$$);
SELECT app.add_constraint_if_absent('rms', 'notifications', 'ck_notifications_status',
    $$CHECK (send_status IN ('QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'BOUNCED', 'COMPLAINED', 'FAILED', 'SUPPRESSED'))$$);
SELECT app.add_constraint_if_absent('rms', 'notifications', 'ck_notifications_recipient',
    $$CHECK (recipient_user_id IS NOT NULL OR recipient_candidate_id IS NOT NULL)$$);
SELECT app.add_constraint_if_absent('rms', 'notifications', 'ck_notifications_attempts',
    $$CHECK (attempt_count >= 0)$$);

SELECT app.add_constraint_if_absent('rms', 'email_delivery_events', 'ck_ede_type',
    $$CHECK (event_type IN ('SEND', 'DELIVERY', 'BOUNCE', 'COMPLAINT', 'REJECT', 'OPEN', 'CLICK', 'RENDERING_FAILURE', 'DELIVERY_DELAY'))$$);

SELECT app.add_constraint_if_absent('rms', 'audit_logs', 'ck_audit_outcome',
    $$CHECK (outcome IN ('SUCCESS', 'FAILURE', 'DENIED'))$$);
SELECT app.add_constraint_if_absent('rms', 'audit_logs', 'ck_audit_actor_type',
    $$CHECK (actor_type IN ('USER', 'CANDIDATE', 'SYSTEM', 'SUPER_ADMIN', 'WEBHOOK'))$$);

SELECT app.add_constraint_if_absent('rms', 'outbox_events', 'ck_outbox_status',
    $$CHECK (status IN ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED', 'DEAD_LETTER'))$$);
SELECT app.add_constraint_if_absent('rms', 'outbox_events', 'ck_outbox_attempts',
    $$CHECK (attempt_count >= 0 AND max_attempts >= 1)$$);

SELECT app.add_constraint_if_absent('rms', 'idempotency_keys', 'ck_ik_status',
    $$CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'FAILED'))$$);
SELECT app.add_constraint_if_absent('rms', 'idempotency_keys', 'ck_ik_expiry',
    $$CHECK (expires_at > created_at)$$);

-- #############################################################################
-- PART 5 - NON-PARTIAL UNIQUE CONSTRAINTS
-- #############################################################################
-- Uniqueness that must also hold for soft-deleted rows, or that applies to
-- platform-global catalogues. Tenant-scoped uniqueness that must ignore
-- soft-deleted rows is implemented as a partial unique index in script 006.
-- #############################################################################

SELECT app.add_constraint_if_absent('rms', 'roles', 'uq_roles_code', 'UNIQUE (role_code)');
SELECT app.add_constraint_if_absent('rms', 'permissions', 'uq_permissions_code', 'UNIQUE (permission_code)');
SELECT app.add_constraint_if_absent('rms', 'role_permissions', 'uq_role_permissions', 'UNIQUE (role_id, permission_id)');

SELECT app.add_constraint_if_absent('rms', 'subscription_plans', 'uq_subscription_plans_code', 'UNIQUE (plan_code)');
SELECT app.add_constraint_if_absent('rms', 'feature_definitions', 'uq_feature_definitions_code', 'UNIQUE (feature_code)');
SELECT app.add_constraint_if_absent('rms', 'subscription_plan_features', 'uq_spf', 'UNIQUE (subscription_plan_id, feature_definition_id)');

SELECT app.add_constraint_if_absent('rms', 'stripe_webhook_events', 'uq_swe_event_id', 'UNIQUE (stripe_event_id)');
SELECT app.add_constraint_if_absent('rms', 'stripe_customers', 'uq_stripe_customers_id', 'UNIQUE (stripe_customer_id)');
SELECT app.add_constraint_if_absent('rms', 'stripe_subscriptions', 'uq_stripe_subscriptions_id', 'UNIQUE (stripe_subscription_id)');

SELECT app.add_constraint_if_absent('rms', 'lookup_lists', 'uq_lookup_lists_code', 'UNIQUE (list_code)');

SELECT app.add_constraint_if_absent('rms', 'cognito_identity_links', 'uq_cil_sub_pool', 'UNIQUE (user_pool_id, cognito_sub, user_id)');

SELECT app.add_constraint_if_absent('rms', 'tenants', 'uq_tenants_code', 'UNIQUE (tenant_code)');

SELECT app.add_constraint_if_absent('rms', 'interview_access_tokens', 'uq_iat_token_hash', 'UNIQUE (token_hash)');

SELECT app.add_constraint_if_absent('rms', 'idempotency_keys', 'uq_ik_scope', 'UNIQUE (tenant_id, request_scope, idempotency_key)');

SELECT app.add_constraint_if_absent('rms', 'interview_answers', 'uq_ia_question', 'UNIQUE (tenant_id, interview_question_id)');
SELECT app.add_constraint_if_absent('rms', 'interview_answer_options', 'uq_iao_selection', 'UNIQUE (interview_answer_id, selected_option_label)');
SELECT app.add_constraint_if_absent('rms', 'interview_questions', 'uq_iq_order', 'UNIQUE (interview_id, display_order)');

SELECT app.add_constraint_if_absent('rms', 'question_evaluations', 'uq_qe_answer', 'UNIQUE (candidate_evaluation_id, interview_answer_id)');
SELECT app.add_constraint_if_absent('rms', 'candidate_evaluations', 'uq_ce_evaluator', 'UNIQUE (interview_id, evaluator_user_id)');

SELECT app.add_constraint_if_absent('rms', 'entitlement_usage', 'uq_eu_period', 'UNIQUE (tenant_id, feature_definition_id, period_start)');
