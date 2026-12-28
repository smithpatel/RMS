-- =============================================================================
-- 001_grant_company_admin_full_access.sql
-- -----------------------------------------------------------------------------
-- Grant company administrators every permission already held by RECRUITER,
-- INTERVIEW_PANEL, HR and CANDIDATE within their own tenant, so a
-- COMPANY_ADMIN can act in place of any of those roles.
-- Idempotent: yes
-- Run as: rms_platform
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

BEGIN;

CREATE TEMP TABLE tmp_company_admin_grants (permission_code text) ON COMMIT DROP;

INSERT INTO tmp_company_admin_grants (permission_code)
VALUES
    -- from RECRUITER
    ('candidate.create'),
    ('candidate.update'),
    ('candidate.delete'),
    ('candidate.assign_job'),
    ('candidate.send_interview'),
    ('interview.revoke'),
    -- from INTERVIEW_PANEL
    ('question.create'),
    ('question.update'),
    ('question.delete'),
    ('question_set.create'),
    ('question_set.update'),
    ('question_set.publish'),
    ('question_set.clone'),
    ('question_set.retire'),
    ('interview.evaluate'),
    -- from HR
    ('offer.create'),
    ('offer.send'),
    ('offer.update_status'),
    -- from CANDIDATE
    ('interview.start'),
    ('interview.submit');

INSERT INTO rms.role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM tmp_company_admin_grants g
  JOIN rms.permissions p ON p.permission_code = g.permission_code
  CROSS JOIN rms.roles r
 WHERE r.role_code = 'COMPANY_ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
