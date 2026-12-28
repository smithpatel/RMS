-- SQL-editor compatible cleanup for uniquely prefixed Playwright records.
-- Replace the tenant UUID below. Leave apply_cleanup FALSE for a preview;
-- change it to TRUE only after reviewing the preview counts.
-- Run this file as a script in a development/test database, not as one query.

BEGIN;

CREATE TEMP TABLE e2e_cleanup_config ON COMMIT DROP AS
SELECT '00000000-0000-0000-0000-000000000000'::uuid AS tenant_id,
       FALSE AS apply_cleanup;

SELECT app.set_tenant_context(tenant_id)
  FROM e2e_cleanup_config;

CREATE TEMP TABLE e2e_cleanup_candidates ON COMMIT DROP AS
SELECT tenant_id, id
  FROM rms.candidates
 WHERE tenant_id = (SELECT tenant_id FROM e2e_cleanup_config)
   AND first_name = 'E2E'
   AND last_name ~ '^Candidate [0-9]+$'
   AND email ~ '^e2e\.[0-9]+@example\.com$';

CREATE TEMP TABLE e2e_cleanup_jobs ON COMMIT DROP AS
SELECT tenant_id, id
  FROM rms.job_requirements
 WHERE tenant_id = (SELECT tenant_id FROM e2e_cleanup_config)
   AND job_title ~ '^E2E Platform Engineer [0-9]+$';

CREATE TEMP TABLE e2e_cleanup_question_sets ON COMMIT DROP AS
SELECT tenant_id, id
  FROM rms.question_sets
 WHERE tenant_id = (SELECT tenant_id FROM e2e_cleanup_config)
   AND name ~ '^E2E Platform Assessment [0-9]+$';

CREATE TEMP TABLE e2e_cleanup_versions ON COMMIT DROP AS
SELECT version.tenant_id, version.id
  FROM rms.question_set_versions AS version
  JOIN e2e_cleanup_question_sets AS target
    ON target.tenant_id = version.tenant_id
   AND target.id = version.question_set_id;

CREATE TEMP TABLE e2e_cleanup_questions ON COMMIT DROP AS
SELECT DISTINCT question.tenant_id, question.id
  FROM rms.question_bank AS question
  LEFT JOIN rms.question_set_questions AS set_question
    ON set_question.tenant_id = question.tenant_id
   AND set_question.question_id = question.id
  LEFT JOIN e2e_cleanup_versions AS target_version
    ON target_version.tenant_id = set_question.tenant_id
   AND target_version.id = set_question.question_set_version_id
 WHERE question.tenant_id = (SELECT tenant_id FROM e2e_cleanup_config)
   AND (
       target_version.id IS NOT NULL
       OR question.question_text ~ '^E2E (descriptive|single-choice|multiple-choice|video) question [0-9]+$'
       OR question.question_text ~ '^Describe how you would build a reliable event-driven service\. Reference [0-9]+\.$'
   );

CREATE TEMP TABLE e2e_cleanup_applications ON COMMIT DROP AS
SELECT application.tenant_id, application.id
  FROM rms.candidate_job_applications AS application
 WHERE application.tenant_id = (SELECT tenant_id FROM e2e_cleanup_config)
   AND (
       EXISTS (
           SELECT 1
             FROM e2e_cleanup_candidates AS candidate
            WHERE candidate.tenant_id = application.tenant_id
              AND candidate.id = application.candidate_id
       )
       OR EXISTS (
           SELECT 1
             FROM e2e_cleanup_jobs AS job
            WHERE job.tenant_id = application.tenant_id
              AND job.id = application.job_requirement_id
       )
   );

CREATE TEMP TABLE e2e_cleanup_interviews ON COMMIT DROP AS
SELECT interview.tenant_id, interview.id
  FROM rms.interviews AS interview
 WHERE interview.tenant_id = (SELECT tenant_id FROM e2e_cleanup_config)
   AND (
       EXISTS (
           SELECT 1
             FROM e2e_cleanup_applications AS application
            WHERE application.tenant_id = interview.tenant_id
              AND application.id = interview.candidate_job_application_id
       )
       OR EXISTS (
           SELECT 1
             FROM e2e_cleanup_versions AS version
            WHERE version.tenant_id = interview.tenant_id
              AND version.id = interview.question_set_version_id
       )
   );

SELECT 'candidates' AS record_type, count(*) AS matching_records FROM e2e_cleanup_candidates
UNION ALL
SELECT 'roles', count(*) FROM e2e_cleanup_jobs
UNION ALL
SELECT 'question sets', count(*) FROM e2e_cleanup_question_sets
UNION ALL
SELECT 'question-bank questions', count(*) FROM e2e_cleanup_questions
UNION ALL
SELECT 'applications', count(*) FROM e2e_cleanup_applications
UNION ALL
SELECT 'interviews', count(*) FROM e2e_cleanup_interviews
ORDER BY record_type;

DO $cleanup$
DECLARE
    v_apply_cleanup boolean;
BEGIN
    SELECT apply_cleanup
      INTO v_apply_cleanup
      FROM e2e_cleanup_config;

    IF NOT EXISTS (SELECT 1 FROM e2e_cleanup_candidates)
       AND NOT EXISTS (SELECT 1 FROM e2e_cleanup_jobs)
       AND NOT EXISTS (SELECT 1 FROM e2e_cleanup_question_sets)
       AND NOT EXISTS (SELECT 1 FROM e2e_cleanup_questions) THEN
        RAISE EXCEPTION 'No matching Playwright test records found for the configured tenant.';
    END IF;

    IF NOT v_apply_cleanup THEN
        RAISE NOTICE 'Preview only: no records changed. Set apply_cleanup to TRUE after reviewing the counts.';
        RETURN;
    END IF;

    UPDATE rms.question_set_versions AS version
       SET status = 'RETIRED',
           retired_at = COALESCE(version.retired_at, now()),
           is_deleted = TRUE,
           deleted_by = version.created_by,
           updated_by = version.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_versions AS target
            WHERE target.tenant_id = version.tenant_id
              AND target.id = version.id
       );

    UPDATE rms.question_set_questions AS set_question
       SET is_deleted = TRUE,
           deleted_by = set_question.created_by,
           updated_by = set_question.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_versions AS target
            WHERE target.tenant_id = set_question.tenant_id
              AND target.id = set_question.question_set_version_id
       );

    UPDATE rms.question_bank AS question
       SET is_active = FALSE,
           is_deleted = TRUE,
           deleted_by = question.created_by,
           updated_by = question.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_questions AS target
            WHERE target.tenant_id = question.tenant_id
              AND target.id = question.id
       );

    UPDATE rms.question_sets AS question_set
       SET status = 'RETIRED',
           retired_at = COALESCE(question_set.retired_at, now()),
           is_deleted = TRUE,
           deleted_by = question_set.created_by,
           updated_by = question_set.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_question_sets AS target
            WHERE target.tenant_id = question_set.tenant_id
              AND target.id = question_set.id
       );

    UPDATE rms.interview_access_tokens AS access_token
       SET is_revoked = TRUE,
           revoked_at = COALESCE(access_token.revoked_at, now()),
           revocation_reason = COALESCE(access_token.revocation_reason, 'Playwright test-data cleanup'),
           revoked_by = access_token.created_by,
           updated_by = access_token.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_interviews AS target
            WHERE target.tenant_id = access_token.tenant_id
              AND target.id = access_token.interview_id
       );

    UPDATE rms.interviews AS interview
       SET revoked_at = COALESCE(interview.revoked_at, now()),
           revocation_reason = COALESCE(interview.revocation_reason, 'Playwright test-data cleanup'),
           revoked_by = interview.created_by,
           is_deleted = TRUE,
           deleted_by = interview.created_by,
           updated_by = interview.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_interviews AS target
            WHERE target.tenant_id = interview.tenant_id
              AND target.id = interview.id
       );

    UPDATE rms.offer_letters AS offer
       SET is_deleted = TRUE,
           deleted_by = offer.created_by,
           updated_by = offer.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_applications AS application
            WHERE application.tenant_id = offer.tenant_id
              AND application.id = offer.candidate_job_application_id
       );

    UPDATE rms.candidate_job_applications AS application
       SET is_deleted = TRUE,
           deleted_by = application.created_by,
           updated_by = application.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_applications AS target
            WHERE target.tenant_id = application.tenant_id
              AND target.id = application.id
       );

    UPDATE rms.candidates AS candidate
       SET is_deleted = TRUE,
           deleted_by = candidate.created_by,
           updated_by = candidate.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_candidates AS target
            WHERE target.tenant_id = candidate.tenant_id
              AND target.id = candidate.id
       );

    UPDATE rms.job_requirements AS job
       SET is_deleted = TRUE,
           deleted_by = job.created_by,
           updated_by = job.created_by
     WHERE EXISTS (
           SELECT 1
             FROM e2e_cleanup_jobs AS target
            WHERE target.tenant_id = job.tenant_id
              AND target.id = job.id
       );
END
$cleanup$;

COMMIT;
