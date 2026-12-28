-- =============================================================================
-- 006_create_indexes.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Partial unique indexes (tenant-scoped business keys that must
--                ignore soft-deleted rows) and the performance indexes that
--                support the application's hot query paths.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes (CREATE INDEX IF NOT EXISTS)
--
-- Index strategy
--   * Every tenant-owned lookup index leads with tenant_id, because RLS adds
--     `tenant_id = app.current_tenant_id()` to every plan.
--   * Nearly all operational indexes are partial on `is_deleted = FALSE`, since
--     ordinary queries never see soft-deleted rows.
--   * Free-text search uses tsvector (GIN) plus pg_trgm for ILIKE prefix search.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

-- #############################################################################
-- PART 1 - TENANT-SCOPED UNIQUE BUSINESS KEYS
-- #############################################################################

-- --- Tenancy ------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_companies_one_per_tenant
    ON rms.companies (tenant_id) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_companies_code
    ON rms.companies (lower(company_code)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_company_settings_one_per_company
    ON rms.company_settings (tenant_id, company_id) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_company_branding_one_per_company
    ON rms.company_branding (tenant_id, company_id) WHERE is_deleted = FALSE;

-- A verified domain maps a sign-in e-mail to exactly one tenant, so it is
-- unique across the whole platform.
CREATE UNIQUE INDEX IF NOT EXISTS uq_company_domains_verified_global
    ON rms.company_domains (domain_normalized) WHERE is_deleted = FALSE AND is_verified = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_company_domains_primary
    ON rms.company_domains (tenant_id, company_id) WHERE is_deleted = FALSE AND is_primary = TRUE;

-- --- Identity -----------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_email
    ON rms.users (tenant_id, email_normalized) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_employee_id
    ON rms.users (tenant_id, upper(btrim(employee_id)))
    WHERE employee_id IS NOT NULL AND is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_memberships
    ON rms.user_tenant_memberships (tenant_id, user_id) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_roles_assignment
    ON rms.user_roles (tenant_id, user_id, role_id) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cognito_links_active_sub
    ON rms.cognito_identity_links (user_pool_id, cognito_sub) WHERE is_active = TRUE;

-- --- Subscriptions ------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_subscriptions_one_live_per_tenant
    ON rms.subscriptions (tenant_id)
    WHERE is_deleted = FALSE AND status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'GRACE');

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenant_feature_overrides_active
    ON rms.tenant_feature_overrides (tenant_id, feature_definition_id)
    WHERE is_deleted = FALSE AND effective_until IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_stripe_customers_tenant
    ON rms.stripe_customers (tenant_id) WHERE is_deleted = FALSE;

-- --- Reference data -----------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_lookup_entries_platform
    ON rms.lookup_entries (lookup_list_id, entry_code)
    WHERE tenant_id IS NULL AND is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_lookup_entries_tenant
    ON rms.lookup_entries (lookup_list_id, tenant_id, entry_code)
    WHERE tenant_id IS NOT NULL AND is_deleted = FALSE;

-- --- Jobs ---------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_jobs_reference_number
    ON rms.job_requirements (tenant_id, upper(job_reference_number)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_required_skills
    ON rms.job_required_skills (tenant_id, job_requirement_id, skill_normalized) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_recruiters
    ON rms.job_recruiters (tenant_id, job_requirement_id, user_id) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_recruiters_primary
    ON rms.job_recruiters (tenant_id, job_requirement_id) WHERE is_deleted = FALSE AND is_primary = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_panels
    ON rms.job_interview_panels (tenant_id, job_requirement_id, user_id, panel_round) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_hr_users
    ON rms.job_hr_users (tenant_id, job_requirement_id, user_id) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_job_salary_permissions
    ON rms.job_salary_permissions (tenant_id, job_requirement_id) WHERE is_deleted = FALSE;

-- --- Candidates: duplicate prevention -----------------------------------------
-- Business rule: one candidate record per real person per tenant.
-- E-mail is the strong key; mobile is the secondary key. Both ignore
-- soft-deleted rows so a deleted candidate can be re-created.
-- Legitimate reapplication NEVER creates a second candidate row - it creates an
-- additional rms.candidate_job_applications row with an incremented
-- attempt_number. See Documentation/database.md ("Candidate identity").
CREATE UNIQUE INDEX IF NOT EXISTS uq_candidates_tenant_email
    ON rms.candidates (tenant_id, email_normalized) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_candidates_tenant_mobile
    ON rms.candidates (tenant_id, mobile_normalized) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_candidates_reference_number
    ON rms.candidates (tenant_id, upper(candidate_reference_number)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_candidate_skills
    ON rms.candidate_skills (tenant_id, candidate_id, skill_normalized) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_candidate_addresses_type
    ON rms.candidate_addresses (tenant_id, candidate_id, address_type) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_candidate_current_resume
    ON rms.candidate_documents (tenant_id, candidate_id)
    WHERE is_deleted = FALSE AND is_current = TRUE AND document_type = 'RESUME';

-- One OPEN application per candidate / job pair; closed applications may repeat.
CREATE UNIQUE INDEX IF NOT EXISTS uq_application_open_per_candidate_job
    ON rms.candidate_job_applications (tenant_id, candidate_id, job_requirement_id)
    WHERE is_deleted = FALSE
      AND application_status NOT IN ('REJECTED', 'WITHDRAWN', 'HIRED', 'OFFER_DECLINED');

CREATE UNIQUE INDEX IF NOT EXISTS uq_application_reference_number
    ON rms.candidate_job_applications (tenant_id, upper(application_reference_number)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_application_attempt
    ON rms.candidate_job_applications (tenant_id, candidate_id, job_requirement_id, attempt_number)
    WHERE is_deleted = FALSE;

-- --- Questions ------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_question_bank_code
    ON rms.question_bank (tenant_id, upper(question_code)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_question_options_label
    ON rms.question_options (tenant_id, question_id, upper(option_label)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_question_correct_options
    ON rms.question_correct_options (tenant_id, question_id, question_option_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_question_sets_code
    ON rms.question_sets (tenant_id, upper(set_code)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_question_set_versions_number
    ON rms.question_set_versions (tenant_id, question_set_id, version_number) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_question_set_versions_one_published
    ON rms.question_set_versions (tenant_id, question_set_id)
    WHERE is_deleted = FALSE AND status = 'PUBLISHED' AND retired_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_qsq_question_per_version
    ON rms.question_set_questions (tenant_id, question_set_version_id, question_id) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_qsq_order_per_version
    ON rms.question_set_questions (tenant_id, question_set_version_id, display_order) WHERE is_deleted = FALSE;

-- --- Interviews -------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_interviews_reference_number
    ON rms.interviews (tenant_id, upper(interview_reference_number)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_interviews_round_per_application
    ON rms.interviews (tenant_id, candidate_job_application_id, interview_round) WHERE is_deleted = FALSE;

-- At most one usable token per interview at any time.
CREATE UNIQUE INDEX IF NOT EXISTS uq_interview_token_active
    ON rms.interview_access_tokens (tenant_id, interview_id)
    WHERE is_revoked = FALSE AND superseded_by_token_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_interview_session_active
    ON rms.interview_sessions (tenant_id, interview_id) WHERE session_status = 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS uq_video_response_current
    ON rms.interview_video_responses (tenant_id, interview_answer_id) WHERE is_current = TRUE;

-- --- Evaluation / offers -----------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_hiring_decision_current
    ON rms.hiring_decisions (tenant_id, candidate_job_application_id, decision_stage) WHERE is_current = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_offer_reference_number
    ON rms.offer_letters (tenant_id, upper(offer_reference_number)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_offer_live_per_application
    ON rms.offer_letters (tenant_id, candidate_job_application_id)
    WHERE is_deleted = FALSE
      AND offer_status NOT IN ('DECLINED', 'EXPIRED', 'WITHDRAWN');

CREATE UNIQUE INDEX IF NOT EXISTS uq_offer_templates_code
    ON rms.offer_letter_templates (tenant_id, upper(template_code)) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_offer_templates_default
    ON rms.offer_letter_templates (tenant_id) WHERE is_deleted = FALSE AND is_default = TRUE;

-- --- Supporting ---------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_file_assets_object
    ON rms.file_assets (bucket_name, object_key) WHERE is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_templates_platform
    ON rms.notification_templates (template_code, channel, locale)
    WHERE tenant_id IS NULL AND is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_templates_tenant
    ON rms.notification_templates (tenant_id, template_code, channel, locale)
    WHERE tenant_id IS NOT NULL AND is_deleted = FALSE;

-- #############################################################################
-- PART 2 - PERFORMANCE INDEXES
-- #############################################################################

-- --- Tenancy / identity ---------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_tenants_status            ON rms.tenants (status, login_enabled) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_tenant_status_history     ON rms.tenant_status_history (tenant_id, changed_at DESC);

CREATE INDEX IF NOT EXISTS ix_users_tenant_status       ON rms.users (tenant_id, status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_users_tenant_enabled      ON rms.users (tenant_id, is_enabled) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_users_email_global        ON rms.users (email_normalized) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_users_name_trgm           ON rms.users USING gin ((first_name || ' ' || last_name) gin_trgm_ops) WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS ix_memberships_user          ON rms.user_tenant_memberships (user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_user_roles_tenant_role    ON rms.user_roles (tenant_id, role_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_user_roles_user           ON rms.user_roles (tenant_id, user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_user_status_history       ON rms.user_status_history (tenant_id, user_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS ix_password_reset_audit      ON rms.password_reset_audit (tenant_id, user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS ix_cognito_links_user        ON rms.cognito_identity_links (user_id);
CREATE INDEX IF NOT EXISTS ix_cognito_links_email       ON rms.cognito_identity_links (lower(email_at_link_time));

-- --- Subscriptions ---------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_subscriptions_tenant      ON rms.subscriptions (tenant_id, status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_subscriptions_period_end  ON rms.subscriptions (current_period_end) WHERE is_deleted = FALSE AND status IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'GRACE');
CREATE INDEX IF NOT EXISTS ix_entitlement_usage_lookup  ON rms.entitlement_usage (tenant_id, feature_definition_id, period_end DESC);
CREATE INDEX IF NOT EXISTS ix_stripe_webhook_unprocessed ON rms.stripe_webhook_events (processing_status, received_at) WHERE processing_status IN ('RECEIVED', 'FAILED');

-- --- Reference data ----------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_lookup_entries_list       ON rms.lookup_entries (lookup_list_id, sort_order) WHERE is_deleted = FALSE AND is_active = TRUE;
CREATE INDEX IF NOT EXISTS ix_lookup_entries_tenant     ON rms.lookup_entries (tenant_id, lookup_list_id) WHERE tenant_id IS NOT NULL AND is_deleted = FALSE;

-- --- Jobs -------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_jobs_tenant_status        ON rms.job_requirements (tenant_id, job_status, created_at DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_jobs_tenant_open          ON rms.job_requirements (tenant_id, closing_date) WHERE is_deleted = FALSE AND job_status = 'OPEN';
CREATE INDEX IF NOT EXISTS ix_jobs_technology           ON rms.job_requirements (tenant_id, technology_entry_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_jobs_search_vector        ON rms.job_requirements USING gin (search_vector);
CREATE INDEX IF NOT EXISTS ix_jobs_title_trgm           ON rms.job_requirements USING gin (job_title gin_trgm_ops) WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS ix_job_recruiters_user       ON rms.job_recruiters (tenant_id, user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_job_panels_user           ON rms.job_interview_panels (tenant_id, user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_job_hr_user               ON rms.job_hr_users (tenant_id, user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_job_required_skills_job   ON rms.job_required_skills (tenant_id, job_requirement_id) WHERE is_deleted = FALSE;

-- --- Candidates --------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_candidates_tenant_status  ON rms.candidates (tenant_id, candidate_status, created_at DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_candidates_owner          ON rms.candidates (tenant_id, owner_user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_candidates_search_vector  ON rms.candidates USING gin (search_vector);
CREATE INDEX IF NOT EXISTS ix_candidates_name_trgm      ON rms.candidates USING gin (full_name gin_trgm_ops) WHERE is_deleted = FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS uq_candidates_tenant_employee_id
    ON rms.candidates (tenant_id, upper(btrim(employee_id)))
    WHERE employee_id IS NOT NULL AND btrim(employee_id) <> '' AND is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_candidates_email_trgm     ON rms.candidates USING gin (email_normalized gin_trgm_ops) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_candidates_experience     ON rms.candidates (tenant_id, total_experience_years) WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS ix_candidate_skills_lookup   ON rms.candidate_skills (tenant_id, skill_normalized) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_candidate_documents_cand  ON rms.candidate_documents (tenant_id, candidate_id) WHERE is_deleted = FALSE;

CREATE INDEX IF NOT EXISTS ix_applications_job          ON rms.candidate_job_applications (tenant_id, job_requirement_id, application_status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_applications_candidate    ON rms.candidate_job_applications (tenant_id, candidate_id, applied_at DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_applications_recruiter    ON rms.candidate_job_applications (tenant_id, assigned_recruiter_user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_applications_hr           ON rms.candidate_job_applications (tenant_id, assigned_hr_user_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_applications_stage        ON rms.candidate_job_applications (tenant_id, current_stage) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_candidate_status_history  ON rms.candidate_status_history (tenant_id, candidate_id, changed_at DESC);

-- --- Questions ------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_question_bank_filter      ON rms.question_bank (tenant_id, question_type, difficulty_level) WHERE is_deleted = FALSE AND is_active = TRUE;
CREATE INDEX IF NOT EXISTS ix_question_bank_technology  ON rms.question_bank (tenant_id, technology_entry_id) WHERE is_deleted = FALSE AND is_active = TRUE;
CREATE INDEX IF NOT EXISTS ix_question_bank_search      ON rms.question_bank USING gin (search_vector);
CREATE INDEX IF NOT EXISTS ix_question_bank_tags        ON rms.question_bank USING gin (tags) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_question_options_question ON rms.question_options (tenant_id, question_id, display_order) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_question_correct_question ON rms.question_correct_options (tenant_id, question_id);

CREATE INDEX IF NOT EXISTS ix_question_sets_filter      ON rms.question_sets (tenant_id, status, technology_entry_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_qsv_set                   ON rms.question_set_versions (tenant_id, question_set_id, version_number DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_qsq_version               ON rms.question_set_questions (tenant_id, question_set_version_id, display_order) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_qsq_question              ON rms.question_set_questions (tenant_id, question_id) WHERE is_deleted = FALSE;

-- --- Interviews ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_interviews_application    ON rms.interviews (tenant_id, candidate_job_application_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_interviews_candidate      ON rms.interviews (tenant_id, candidate_id, created_at DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_interviews_job_status     ON rms.interviews (tenant_id, job_requirement_id, interview_status) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_interviews_pending_expiry ON rms.interviews (expires_at) WHERE is_deleted = FALSE AND interview_status IN ('NOT_STARTED', 'INVITED', 'IN_PROGRESS');
CREATE INDEX IF NOT EXISTS ix_interviews_reminder       ON rms.interviews (tenant_id, expires_at) WHERE is_deleted = FALSE AND interview_status = 'INVITED' AND reminder_sent_at IS NULL;

-- Token validation is a single indexed lookup on the non-secret prefix,
-- followed by a constant-time comparison of the full hash in the application.
CREATE INDEX IF NOT EXISTS ix_interview_tokens_prefix   ON rms.interview_access_tokens (token_lookup_prefix) WHERE is_revoked = FALSE;
CREATE INDEX IF NOT EXISTS ix_interview_tokens_interview ON rms.interview_access_tokens (tenant_id, interview_id, issued_at DESC);
CREATE INDEX IF NOT EXISTS ix_interview_tokens_expiry   ON rms.interview_access_tokens (expires_at) WHERE is_revoked = FALSE;

CREATE INDEX IF NOT EXISTS ix_interview_sessions_iv     ON rms.interview_sessions (tenant_id, interview_id, started_at DESC);
CREATE INDEX IF NOT EXISTS ix_interview_sessions_stale  ON rms.interview_sessions (server_deadline_at) WHERE session_status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS ix_interview_questions_iv    ON rms.interview_questions (tenant_id, interview_id, display_order);
CREATE INDEX IF NOT EXISTS ix_interview_answers_iv      ON rms.interview_answers (tenant_id, interview_id);
CREATE INDEX IF NOT EXISTS ix_interview_answers_status  ON rms.interview_answers (tenant_id, interview_id, answer_status);
CREATE INDEX IF NOT EXISTS ix_interview_answer_options  ON rms.interview_answer_options (tenant_id, interview_answer_id);
CREATE INDEX IF NOT EXISTS ix_video_responses_answer    ON rms.interview_video_responses (tenant_id, interview_answer_id);
CREATE INDEX IF NOT EXISTS ix_video_responses_pending   ON rms.interview_video_responses (processing_status, created_at) WHERE processing_status IN ('PENDING', 'UPLOADED', 'PROCESSING');

CREATE INDEX IF NOT EXISTS ix_interview_events_iv       ON rms.interview_events (tenant_id, interview_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS ix_interview_events_security ON rms.interview_events (tenant_id, occurred_at DESC) WHERE event_severity = 'SECURITY';

-- --- Evaluation ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_evaluations_interview     ON rms.candidate_evaluations (tenant_id, interview_id);
CREATE INDEX IF NOT EXISTS ix_evaluations_evaluator     ON rms.candidate_evaluations (tenant_id, evaluator_user_id, evaluation_status);
CREATE INDEX IF NOT EXISTS ix_evaluations_application   ON rms.candidate_evaluations (tenant_id, candidate_job_application_id);
CREATE INDEX IF NOT EXISTS ix_question_evaluations_eval ON rms.question_evaluations (tenant_id, candidate_evaluation_id);
CREATE INDEX IF NOT EXISTS ix_hiring_decisions_app      ON rms.hiring_decisions (tenant_id, candidate_job_application_id, decided_at DESC);
CREATE INDEX IF NOT EXISTS ix_evaluator_comments_subject ON rms.evaluator_comments (tenant_id, subject_type, subject_id, created_at DESC);

-- --- Offers ----------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_offers_application        ON rms.offer_letters (tenant_id, candidate_job_application_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_offers_status             ON rms.offer_letters (tenant_id, offer_status, created_at DESC) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_offers_expiry             ON rms.offer_letters (offer_valid_until) WHERE is_deleted = FALSE AND offer_status IN ('SENT', 'VIEWED');
CREATE INDEX IF NOT EXISTS ix_offer_status_history      ON rms.offer_status_history (tenant_id, offer_letter_id, changed_at DESC);

-- --- Supporting -------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ix_file_assets_owner         ON rms.file_assets (tenant_id, owner_entity_type, owner_entity_id) WHERE is_deleted = FALSE;
CREATE INDEX IF NOT EXISTS ix_file_assets_pending       ON rms.file_assets (upload_status, upload_requested_at) WHERE upload_status = 'PENDING';
CREATE INDEX IF NOT EXISTS ix_file_assets_scan_queue    ON rms.file_assets (scan_status, upload_completed_at) WHERE scan_status IN ('PENDING', 'NOT_SCANNED') AND upload_status = 'CONFIRMED';
CREATE INDEX IF NOT EXISTS ix_file_assets_retention     ON rms.file_assets (retention_until) WHERE is_deleted = FALSE AND retention_until IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_notifications_queue       ON rms.notifications (send_status, queued_at) WHERE send_status IN ('QUEUED', 'SENDING');
CREATE INDEX IF NOT EXISTS ix_notifications_tenant      ON rms.notifications (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_notifications_recipient   ON rms.notifications (tenant_id, recipient_user_id, created_at DESC) WHERE recipient_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_notifications_provider_id ON rms.notifications (provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_email_events_notification ON rms.email_delivery_events (tenant_id, notification_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS ix_audit_logs_tenant_time    ON rms.audit_logs (tenant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS ix_audit_logs_entity         ON rms.audit_logs (tenant_id, entity_type, entity_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS ix_audit_logs_actor          ON rms.audit_logs (tenant_id, actor_user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS ix_audit_logs_sensitive      ON rms.audit_logs (tenant_id, occurred_at DESC) WHERE is_sensitive_access = TRUE;
CREATE INDEX IF NOT EXISTS ix_audit_logs_correlation    ON rms.audit_logs (correlation_id) WHERE correlation_id IS NOT NULL;
-- BRIN keeps the time-range scan cheap as the table grows.
CREATE INDEX IF NOT EXISTS ix_audit_logs_occurred_brin  ON rms.audit_logs USING brin (occurred_at) WITH (pages_per_range = 64);

CREATE INDEX IF NOT EXISTS ix_outbox_dispatch           ON rms.outbox_events (status, available_at, id) WHERE status IN ('PENDING', 'FAILED');
CREATE INDEX IF NOT EXISTS ix_outbox_aggregate          ON rms.outbox_events (tenant_id, aggregate_type, aggregate_id);
CREATE INDEX IF NOT EXISTS ix_outbox_stale_locks        ON rms.outbox_events (locked_at) WHERE status = 'PROCESSING';

CREATE INDEX IF NOT EXISTS ix_idempotency_expiry        ON rms.idempotency_keys (expires_at);
