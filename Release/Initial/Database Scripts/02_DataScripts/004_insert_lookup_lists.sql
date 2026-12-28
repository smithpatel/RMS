-- =============================================================================
-- 004_insert_lookup_lists.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the reference-data list definitions.
-- Run as       : rms_platform
-- Idempotent   : yes - conflict-safe on list_code
--
-- allows_tenant_entries = TRUE marks an OPEN vocabulary: a Company Admin or
-- Recruiter holding lookup.manage may add tenant-scoped entries (rows where
-- rms.lookup_entries.tenant_id is set). Closed vocabularies are referenced by
-- check constraints in the schema and must never be extended at runtime.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

INSERT INTO rms.lookup_lists (list_code, display_name, description, is_system, allows_tenant_entries)
VALUES
    ('TECHNOLOGY',          'Technology',           'Technologies and skill areas used by jobs, questions and candidates.', TRUE, TRUE),
    ('EXPERIENCE_LEVEL',    'Experience Level',     'Seniority bands used by jobs and question sets.',                      TRUE, FALSE),
    ('NOTICE_PERIOD',       'Notice Period',        'Candidate notice period bands.',                                       TRUE, FALSE),
    ('QUESTION_TYPE',       'Question Type',        'Supported question formats. Closed vocabulary.',                       TRUE, FALSE),
    ('RATING_TYPE',         'Rating Type',          'Evaluation modes. Closed vocabulary.',                                 TRUE, FALSE),
    ('DIFFICULTY_LEVEL',    'Difficulty Level',     'Question difficulty bands. Closed vocabulary.',                        TRUE, FALSE),
    ('PROFICIENCY_LEVEL',   'Proficiency Level',    'Candidate skill proficiency. Closed vocabulary.',                      TRUE, FALSE),
    ('CANDIDATE_STATUS',    'Candidate Status',     'Lifecycle status of a candidate record. Closed vocabulary.',           TRUE, FALSE),
    ('APPLICATION_STATUS',  'Application Status',   'Status of a candidate job application. Closed vocabulary.',            TRUE, FALSE),
    ('APPLICATION_STAGE',   'Application Stage',    'Pipeline stage of a candidate job application. Closed vocabulary.',    TRUE, FALSE),
    ('JOB_TYPE',            'Employment Type',      'Employment type of a job requirement. Closed vocabulary.',             TRUE, FALSE),
    ('WORK_MODE',           'Work Mode',            'Office, remote or hybrid. Closed vocabulary.',                         TRUE, FALSE),
    ('JOB_STATUS',          'Job Status',           'Lifecycle status of a job requirement. Closed vocabulary.',            TRUE, FALSE),
    ('INTERVIEW_STATUS',    'Interview Status',     'Lifecycle status of an interview. Closed vocabulary.',                 TRUE, FALSE),
    ('OFFER_STATUS',        'Offer Status',         'Lifecycle status of an offer letter. Closed vocabulary.',              TRUE, FALSE),
    ('ONBOARDING_STATUS',   'Onboarding Status',    'Post-acceptance onboarding progress. Closed vocabulary.',              TRUE, FALSE),
    ('SUBSCRIPTION_STATUS', 'Subscription Status',  'Lifecycle status of a tenant subscription. Closed vocabulary.',        TRUE, FALSE),
    ('CANDIDATE_SOURCE',    'Candidate Source',     'Where the candidate came from.',                                       TRUE, TRUE),
    ('DOCUMENT_TYPE',       'Document Type',        'Candidate document categories. Closed vocabulary.',                    TRUE, FALSE),
    ('CURRENCY',            'Currency',             'ISO 4217 currencies offered by the platform.',                         TRUE, TRUE)
ON CONFLICT (list_code) DO UPDATE
   SET display_name          = EXCLUDED.display_name,
       description           = EXCLUDED.description,
       is_system             = EXCLUDED.is_system,
       allows_tenant_entries = EXCLUDED.allows_tenant_entries;

DO $$
DECLARE
    v_count integer;
BEGIN
    SELECT count(*) INTO v_count FROM rms.lookup_lists;
    RAISE NOTICE 'Lookup lists seeded (% total).', v_count;
END
$$;
