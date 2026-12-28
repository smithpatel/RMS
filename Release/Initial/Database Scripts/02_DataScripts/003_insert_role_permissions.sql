-- =============================================================================
-- 003_insert_role_permissions.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the default role -> permission matrix.
-- Run as       : rms_platform
-- Idempotent   : yes - the mapping is rebuilt from the declared matrix, so
--                removing a row from this script removes it from the database.
--
-- Design notes
--   * SUPER_ADMIN is deliberately NOT granted candidate, interview, question or
--     offer permissions. Platform administration must not imply the ability to
--     read a customer's candidate pipeline. Break-glass access is a separate,
--     audited procedure (see Documentation/operations.md).
--   * salary.view / salary.update are granted to roles that MAY hold them, but
--     the effective answer is still decided per job by
--     rms.job_salary_permissions. Holding the permission is necessary, never
--     sufficient.
--   * Permissions marked requires_assignment additionally need the user to be
--     assigned to the job or to own the candidate record.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

BEGIN;

CREATE TEMP TABLE tmp_role_permission_matrix (role_code text, permission_code text) ON COMMIT DROP;

INSERT INTO tmp_role_permission_matrix (role_code, permission_code)
VALUES
    -- =========================================================================
    -- SUPER_ADMIN - platform administration only
    -- =========================================================================
    ('SUPER_ADMIN', 'company.create'),
    ('SUPER_ADMIN', 'company.read'),
    ('SUPER_ADMIN', 'company.update'),
    ('SUPER_ADMIN', 'company.delete'),
    ('SUPER_ADMIN', 'company.restore'),
    ('SUPER_ADMIN', 'company.disable'),
    ('SUPER_ADMIN', 'company.enable_login'),
    ('SUPER_ADMIN', 'company.upload_logo'),
    ('SUPER_ADMIN', 'company.manage_settings'),
    ('SUPER_ADMIN', 'user.create'),
    ('SUPER_ADMIN', 'user.read'),
    ('SUPER_ADMIN', 'user.update'),
    ('SUPER_ADMIN', 'user.disable'),
    ('SUPER_ADMIN', 'user.assign_role'),
    ('SUPER_ADMIN', 'user.reset_password'),
    ('SUPER_ADMIN', 'subscription.manage'),
    ('SUPER_ADMIN', 'entitlement.manage'),
    ('SUPER_ADMIN', 'report.view'),
    ('SUPER_ADMIN', 'audit.view'),
    ('SUPER_ADMIN', 'audit.export'),
    ('SUPER_ADMIN', 'lookup.manage'),
    ('SUPER_ADMIN', 'file.upload'),
    ('SUPER_ADMIN', 'file.download'),

    -- =========================================================================
    -- COMPANY_ADMIN - full administration of one company
    -- =========================================================================
    ('COMPANY_ADMIN', 'company.read'),
    ('COMPANY_ADMIN', 'company.update'),
    ('COMPANY_ADMIN', 'company.upload_logo'),
    ('COMPANY_ADMIN', 'company.manage_settings'),
    ('COMPANY_ADMIN', 'user.create'),
    ('COMPANY_ADMIN', 'user.read'),
    ('COMPANY_ADMIN', 'user.update'),
    ('COMPANY_ADMIN', 'user.delete'),
    ('COMPANY_ADMIN', 'user.disable'),
    ('COMPANY_ADMIN', 'user.assign_role'),
    ('COMPANY_ADMIN', 'user.reset_password'),
    ('COMPANY_ADMIN', 'job.create'),
    ('COMPANY_ADMIN', 'job.read'),
    ('COMPANY_ADMIN', 'job.update'),
    ('COMPANY_ADMIN', 'job.delete'),
    ('COMPANY_ADMIN', 'job.assign_recruiter'),
    ('COMPANY_ADMIN', 'job.assign_panel'),
    ('COMPANY_ADMIN', 'job.assign_hr'),
    ('COMPANY_ADMIN', 'job.configure_salary_access'),
    ('COMPANY_ADMIN', 'candidate.read'),
    ('COMPANY_ADMIN', 'candidate.view_result'),
    ('COMPANY_ADMIN', 'question.read'),
    ('COMPANY_ADMIN', 'question_set.read'),
    ('COMPANY_ADMIN', 'interview.review'),
    ('COMPANY_ADMIN', 'offer.view'),
    ('COMPANY_ADMIN', 'salary.view'),
    ('COMPANY_ADMIN', 'salary.update'),
    ('COMPANY_ADMIN', 'report.view'),
    ('COMPANY_ADMIN', 'audit.view'),
    ('COMPANY_ADMIN', 'audit.export'),
    ('COMPANY_ADMIN', 'lookup.manage'),
    ('COMPANY_ADMIN', 'file.upload'),
    ('COMPANY_ADMIN', 'file.download'),

    -- =========================================================================
    -- RECRUITER - candidate pipeline
    -- =========================================================================
    ('RECRUITER', 'job.create'),
    ('RECRUITER', 'job.read'),
    ('RECRUITER', 'candidate.create'),
    ('RECRUITER', 'candidate.read'),
    ('RECRUITER', 'candidate.update'),
    ('RECRUITER', 'candidate.delete'),
    ('RECRUITER', 'candidate.assign_job'),
    ('RECRUITER', 'candidate.send_interview'),
    ('RECRUITER', 'question_set.read'),
    ('RECRUITER', 'candidate.view_result'),
    ('RECRUITER', 'interview.revoke'),
    ('RECRUITER', 'salary.view'),
    ('RECRUITER', 'report.view'),
    ('RECRUITER', 'lookup.manage'),
    ('RECRUITER', 'file.upload'),
    ('RECRUITER', 'file.download'),

    -- =========================================================================
    -- INTERVIEW_PANEL - question authoring and evaluation
    -- =========================================================================
    ('INTERVIEW_PANEL', 'job.read'),
    ('INTERVIEW_PANEL', 'candidate.read'),
    ('INTERVIEW_PANEL', 'candidate.view_result'),
    ('INTERVIEW_PANEL', 'question.create'),
    ('INTERVIEW_PANEL', 'question.read'),
    ('INTERVIEW_PANEL', 'question.update'),
    ('INTERVIEW_PANEL', 'question.delete'),
    ('INTERVIEW_PANEL', 'question_set.create'),
    ('INTERVIEW_PANEL', 'question_set.read'),
    ('INTERVIEW_PANEL', 'question_set.update'),
    ('INTERVIEW_PANEL', 'question_set.publish'),
    ('INTERVIEW_PANEL', 'question_set.clone'),
    ('INTERVIEW_PANEL', 'question_set.retire'),
    ('INTERVIEW_PANEL', 'interview.review'),
    ('INTERVIEW_PANEL', 'interview.evaluate'),
    ('INTERVIEW_PANEL', 'salary.view'),
    ('INTERVIEW_PANEL', 'salary.update'),
    ('INTERVIEW_PANEL', 'report.view'),
    ('INTERVIEW_PANEL', 'lookup.manage'),
    ('INTERVIEW_PANEL', 'file.download'),

    -- =========================================================================
    -- HR - results, offers and onboarding
    -- =========================================================================
    ('HR', 'job.read'),
    ('HR', 'candidate.read'),
    ('HR', 'candidate.view_result'),
    ('HR', 'interview.review'),
    ('HR', 'offer.create'),
    ('HR', 'offer.view'),
    ('HR', 'offer.send'),
    ('HR', 'offer.update_status'),
    ('HR', 'salary.view'),
    ('HR', 'salary.update'),
    ('HR', 'report.view'),
    ('HR', 'file.upload'),
    ('HR', 'file.download'),

    -- =========================================================================
    -- CANDIDATE - assessment only
    -- =========================================================================
    ('CANDIDATE', 'interview.start'),
    ('CANDIDATE', 'interview.submit'),
    ('CANDIDATE', 'file.upload'),
    ('CANDIDATE', 'file.download');

-- -----------------------------------------------------------------------------
-- Fail fast on a typo in the matrix above
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_bad text;
BEGIN
    SELECT string_agg(DISTINCT m.permission_code, ', ')
      INTO v_bad
      FROM tmp_role_permission_matrix m
      LEFT JOIN rms.permissions p ON p.permission_code = m.permission_code
     WHERE p.id IS NULL;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Unknown permission codes in matrix: %', v_bad;
    END IF;

    SELECT string_agg(DISTINCT m.role_code, ', ')
      INTO v_bad
      FROM tmp_role_permission_matrix m
      LEFT JOIN rms.roles r ON r.role_code = m.role_code
     WHERE r.id IS NULL;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Unknown role codes in matrix: %', v_bad;
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- Apply: insert new grants, then remove grants that are no longer declared
-- -----------------------------------------------------------------------------
INSERT INTO rms.role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM tmp_role_permission_matrix m
  JOIN rms.roles       r ON r.role_code       = m.role_code
  JOIN rms.permissions p ON p.permission_code = m.permission_code
ON CONFLICT (role_id, permission_id) DO NOTHING;

DELETE FROM rms.role_permissions rp
 WHERE NOT EXISTS (
        SELECT 1
          FROM tmp_role_permission_matrix m
          JOIN rms.roles       r ON r.role_code       = m.role_code
          JOIN rms.permissions p ON p.permission_code = m.permission_code
         WHERE r.id = rp.role_id
           AND p.id = rp.permission_id
       );

COMMIT;

DO $$
DECLARE
    v_row record;
BEGIN
    FOR v_row IN
        SELECT r.role_code, count(*) AS granted
          FROM rms.role_permissions rp
          JOIN rms.roles r ON r.id = rp.role_id
         GROUP BY r.role_code
         ORDER BY r.role_code
    LOOP
        RAISE NOTICE 'Role % -> % permissions', v_row.role_code, v_row.granted;
    END LOOP;
END
$$;
