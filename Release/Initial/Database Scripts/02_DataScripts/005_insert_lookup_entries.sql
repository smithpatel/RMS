-- =============================================================================
-- 005_insert_lookup_entries.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the platform-supplied reference data entries
--                (tenant_id IS NULL, visible to every tenant).
-- Run as       : rms_platform
-- Idempotent   : yes - ON CONFLICT targets the partial unique index
--                uq_lookup_entries_platform.
--
-- Closed vocabularies below mirror the CHECK constraints in
-- 005_create_constraints.sql exactly. If one changes, the other must change in
-- the same release - 012_schema_verification.sql and the API contract tests
-- both guard this.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

BEGIN;

CREATE TEMP TABLE tmp_lookup_entries (
    list_code    text NOT NULL,
    entry_code   text NOT NULL,
    display_name text NOT NULL,
    sort_order   integer NOT NULL,
    numeric_value numeric(19,4) NULL,
    description  text NULL
) ON COMMIT DROP;

INSERT INTO tmp_lookup_entries (list_code, entry_code, display_name, sort_order, numeric_value, description) VALUES
-- ---------------------------------------------------------------------------
-- TECHNOLOGY (open vocabulary - tenants may add more)
-- ---------------------------------------------------------------------------
('TECHNOLOGY', 'JAVA',              'Java',                   10,  NULL, NULL),
('TECHNOLOGY', 'DOTNET',            '.NET / C#',              20,  NULL, NULL),
('TECHNOLOGY', 'NODEJS',            'Node.js',                30,  NULL, NULL),
('TECHNOLOGY', 'PYTHON',            'Python',                 40,  NULL, NULL),
('TECHNOLOGY', 'GOLANG',            'Go',                     50,  NULL, NULL),
('TECHNOLOGY', 'PHP',               'PHP',                    60,  NULL, NULL),
('TECHNOLOGY', 'RUBY',              'Ruby',                   70,  NULL, NULL),
('TECHNOLOGY', 'REACT',             'React',                  80,  NULL, NULL),
('TECHNOLOGY', 'ANGULAR',           'Angular',                90,  NULL, NULL),
('TECHNOLOGY', 'VUE',               'Vue.js',                100,  NULL, NULL),
('TECHNOLOGY', 'REACT_NATIVE',      'React Native',          110,  NULL, NULL),
('TECHNOLOGY', 'FLUTTER',           'Flutter',               120,  NULL, NULL),
('TECHNOLOGY', 'ANDROID',           'Android',               130,  NULL, NULL),
('TECHNOLOGY', 'IOS',               'iOS',                   140,  NULL, NULL),
('TECHNOLOGY', 'SQL',               'SQL / RDBMS',           150,  NULL, NULL),
('TECHNOLOGY', 'POSTGRESQL',        'PostgreSQL',            160,  NULL, NULL),
('TECHNOLOGY', 'MONGODB',           'MongoDB',               170,  NULL, NULL),
('TECHNOLOGY', 'AWS',               'AWS',                   180,  NULL, NULL),
('TECHNOLOGY', 'AZURE',             'Azure',                 190,  NULL, NULL),
('TECHNOLOGY', 'GCP',               'Google Cloud',          200,  NULL, NULL),
('TECHNOLOGY', 'DEVOPS',            'DevOps',                210,  NULL, NULL),
('TECHNOLOGY', 'KUBERNETES',        'Kubernetes',            220,  NULL, NULL),
('TECHNOLOGY', 'DATA_ENGINEERING',  'Data Engineering',      230,  NULL, NULL),
('TECHNOLOGY', 'DATA_SCIENCE',      'Data Science / ML',     240,  NULL, NULL),
('TECHNOLOGY', 'QA_AUTOMATION',     'QA Automation',         250,  NULL, NULL),
('TECHNOLOGY', 'MANUAL_TESTING',    'Manual Testing',        260,  NULL, NULL),
('TECHNOLOGY', 'UI_UX',             'UI / UX Design',        270,  NULL, NULL),
('TECHNOLOGY', 'BUSINESS_ANALYSIS', 'Business Analysis',     280,  NULL, NULL),
('TECHNOLOGY', 'PROJECT_MANAGEMENT','Project Management',    290,  NULL, NULL),
('TECHNOLOGY', 'CYBERSECURITY',     'Cybersecurity',         300,  NULL, NULL),
('TECHNOLOGY', 'SALESFORCE',        'Salesforce',            310,  NULL, NULL),
('TECHNOLOGY', 'SAP',               'SAP',                   320,  NULL, NULL),
('TECHNOLOGY', 'OTHER',             'Other',                 999,  NULL, NULL),

-- ---------------------------------------------------------------------------
-- EXPERIENCE_LEVEL (numeric_value = lower bound in years)
-- ---------------------------------------------------------------------------
('EXPERIENCE_LEVEL', 'FRESHER',    'Fresher (0-1 years)',      10, 0,  NULL),
('EXPERIENCE_LEVEL', 'JUNIOR',     'Junior (1-3 years)',       20, 1,  NULL),
('EXPERIENCE_LEVEL', 'MID',        'Mid level (3-6 years)',    30, 3,  NULL),
('EXPERIENCE_LEVEL', 'SENIOR',     'Senior (6-10 years)',      40, 6,  NULL),
('EXPERIENCE_LEVEL', 'LEAD',       'Lead (10-15 years)',       50, 10, NULL),
('EXPERIENCE_LEVEL', 'PRINCIPAL',  'Principal (15+ years)',    60, 15, NULL),

-- ---------------------------------------------------------------------------
-- NOTICE_PERIOD (numeric_value = days)
-- ---------------------------------------------------------------------------
('NOTICE_PERIOD', 'IMMEDIATE',  'Immediate',        10, 0,   NULL),
('NOTICE_PERIOD', 'DAYS_15',    '15 days',          20, 15,  NULL),
('NOTICE_PERIOD', 'DAYS_30',    '30 days',          30, 30,  NULL),
('NOTICE_PERIOD', 'DAYS_45',    '45 days',          40, 45,  NULL),
('NOTICE_PERIOD', 'DAYS_60',    '60 days',          50, 60,  NULL),
('NOTICE_PERIOD', 'DAYS_90',    '90 days',          60, 90,  NULL),
('NOTICE_PERIOD', 'SERVING',    'Currently serving',70, NULL, NULL),

-- ---------------------------------------------------------------------------
-- QUESTION_TYPE (closed - mirrors ck_qb_type)
-- ---------------------------------------------------------------------------
('QUESTION_TYPE', 'SINGLE_CHOICE',   'Single choice',    10, NULL, 'Exactly one correct option when automated scoring is enabled.'),
('QUESTION_TYPE', 'MULTIPLE_CHOICE', 'Multiple choice',  20, NULL, 'One or more correct options.'),
('QUESTION_TYPE', 'DESCRIPTIVE',     'Descriptive',      30, NULL, 'Free text answer. Always manually reviewed.'),
('QUESTION_TYPE', 'VIDEO_RECORDING', 'Video answer',     40, NULL, 'Recorded video answer. Always manually reviewed.'),

-- ---------------------------------------------------------------------------
-- RATING_TYPE (closed - mirrors ck_qb_rating_type)
-- ---------------------------------------------------------------------------
('RATING_TYPE', 'CORRECT_INCORRECT', 'Correct / Incorrect', 10, NULL, 'Binary evaluation.'),
('RATING_TYPE', 'ONE_TO_FIVE',       'Rating 1 to 5',       20, NULL, 'Integer rating between 1 and 5 inclusive.'),

-- ---------------------------------------------------------------------------
-- DIFFICULTY_LEVEL / PROFICIENCY_LEVEL (closed)
-- ---------------------------------------------------------------------------
('DIFFICULTY_LEVEL', 'EASY',   'Easy',   10, NULL, NULL),
('DIFFICULTY_LEVEL', 'MEDIUM', 'Medium', 20, NULL, NULL),
('DIFFICULTY_LEVEL', 'HARD',   'Hard',   30, NULL, NULL),
('DIFFICULTY_LEVEL', 'EXPERT', 'Expert', 40, NULL, NULL),

('PROFICIENCY_LEVEL', 'BEGINNER',     'Beginner',     10, NULL, NULL),
('PROFICIENCY_LEVEL', 'INTERMEDIATE', 'Intermediate', 20, NULL, NULL),
('PROFICIENCY_LEVEL', 'ADVANCED',     'Advanced',     30, NULL, NULL),
('PROFICIENCY_LEVEL', 'EXPERT',       'Expert',       40, NULL, NULL),

-- ---------------------------------------------------------------------------
-- CANDIDATE_STATUS (closed - mirrors ck_candidates_status)
-- ---------------------------------------------------------------------------
('CANDIDATE_STATUS', 'NEW',         'New',          10, NULL, NULL),
('CANDIDATE_STATUS', 'SCREENING',   'Screening',    20, NULL, NULL),
('CANDIDATE_STATUS', 'ACTIVE',      'Active',       30, NULL, NULL),
('CANDIDATE_STATUS', 'ON_HOLD',     'On hold',      40, NULL, NULL),
('CANDIDATE_STATUS', 'HIRED',       'Hired',        50, NULL, NULL),
('CANDIDATE_STATUS', 'REJECTED',    'Rejected',     60, NULL, NULL),
('CANDIDATE_STATUS', 'WITHDRAWN',   'Withdrawn',    70, NULL, NULL),
('CANDIDATE_STATUS', 'BLACKLISTED', 'Blacklisted',  80, NULL, NULL),

-- ---------------------------------------------------------------------------
-- APPLICATION_STATUS (closed - mirrors ck_cja_status)
-- ---------------------------------------------------------------------------
('APPLICATION_STATUS', 'APPLIED',                 'Applied',                  10, NULL, NULL),
('APPLICATION_STATUS', 'SCREENING',               'Screening',                20, NULL, NULL),
('APPLICATION_STATUS', 'SHORTLISTED',             'Shortlisted',              30, NULL, NULL),
('APPLICATION_STATUS', 'ASSESSMENT_SENT',         'Assessment sent',          40, NULL, NULL),
('APPLICATION_STATUS', 'ASSESSMENT_IN_PROGRESS',  'Assessment in progress',   50, NULL, NULL),
('APPLICATION_STATUS', 'ASSESSMENT_COMPLETED',    'Assessment completed',     60, NULL, NULL),
('APPLICATION_STATUS', 'UNDER_REVIEW',            'Under review',             70, NULL, NULL),
('APPLICATION_STATUS', 'INTERVIEW_SCHEDULED',     'Interview scheduled',      80, NULL, NULL),
('APPLICATION_STATUS', 'SELECTED',                'Selected',                 90, NULL, NULL),
('APPLICATION_STATUS', 'OFFER_SENT',              'Offer sent',              100, NULL, NULL),
('APPLICATION_STATUS', 'OFFER_ACCEPTED',          'Offer accepted',          110, NULL, NULL),
('APPLICATION_STATUS', 'OFFER_DECLINED',          'Offer declined',          120, NULL, NULL),
('APPLICATION_STATUS', 'HIRED',                   'Hired',                   130, NULL, NULL),
('APPLICATION_STATUS', 'REJECTED',                'Rejected',                140, NULL, NULL),
('APPLICATION_STATUS', 'WITHDRAWN',               'Withdrawn',               150, NULL, NULL),
('APPLICATION_STATUS', 'ON_HOLD',                 'On hold',                 160, NULL, NULL),

-- ---------------------------------------------------------------------------
-- APPLICATION_STAGE (closed - mirrors ck_cja_stage)
-- ---------------------------------------------------------------------------
('APPLICATION_STAGE', 'SCREENING',        'Screening',        10, NULL, NULL),
('APPLICATION_STAGE', 'ASSESSMENT',       'Assessment',       20, NULL, NULL),
('APPLICATION_STAGE', 'TECHNICAL_REVIEW', 'Technical review', 30, NULL, NULL),
('APPLICATION_STAGE', 'PANEL_INTERVIEW',  'Panel interview',  40, NULL, NULL),
('APPLICATION_STAGE', 'HR_REVIEW',        'HR review',        50, NULL, NULL),
('APPLICATION_STAGE', 'OFFER',            'Offer',            60, NULL, NULL),
('APPLICATION_STAGE', 'ONBOARDING',       'Onboarding',       70, NULL, NULL),
('APPLICATION_STAGE', 'CLOSED',           'Closed',           80, NULL, NULL),

-- ---------------------------------------------------------------------------
-- JOB_TYPE / WORK_MODE / JOB_STATUS (closed)
-- ---------------------------------------------------------------------------
('JOB_TYPE', 'FULL_TIME',  'Full time',  10, NULL, NULL),
('JOB_TYPE', 'PART_TIME',  'Part time',  20, NULL, NULL),
('JOB_TYPE', 'CONTRACT',   'Contract',   30, NULL, NULL),
('JOB_TYPE', 'INTERNSHIP', 'Internship', 40, NULL, NULL),
('JOB_TYPE', 'TEMPORARY',  'Temporary',  50, NULL, NULL),

('WORK_MODE', 'OFFICE', 'Office',  10, NULL, NULL),
('WORK_MODE', 'REMOTE', 'Remote',  20, NULL, NULL),
('WORK_MODE', 'HYBRID', 'Hybrid',  30, NULL, NULL),

('JOB_STATUS', 'DRAFT',     'Draft',     10, NULL, NULL),
('JOB_STATUS', 'OPEN',      'Open',      20, NULL, NULL),
('JOB_STATUS', 'ON_HOLD',   'On hold',   30, NULL, NULL),
('JOB_STATUS', 'FILLED',    'Filled',    40, NULL, NULL),
('JOB_STATUS', 'CLOSED',    'Closed',    50, NULL, NULL),
('JOB_STATUS', 'CANCELLED', 'Cancelled', 60, NULL, NULL),

-- ---------------------------------------------------------------------------
-- INTERVIEW_STATUS (closed - mirrors ck_interviews_status)
-- ---------------------------------------------------------------------------
('INTERVIEW_STATUS', 'NOT_STARTED', 'Not started', 10, NULL, NULL),
('INTERVIEW_STATUS', 'INVITED',     'Invited',     20, NULL, NULL),
('INTERVIEW_STATUS', 'IN_PROGRESS', 'In progress', 30, NULL, NULL),
('INTERVIEW_STATUS', 'SUBMITTED',   'Submitted',   40, NULL, NULL),
('INTERVIEW_STATUS', 'EVALUATED',   'Evaluated',   50, NULL, NULL),
('INTERVIEW_STATUS', 'EXPIRED',     'Expired',     60, NULL, NULL),
('INTERVIEW_STATUS', 'REVOKED',     'Revoked',     70, NULL, NULL),
('INTERVIEW_STATUS', 'CANCELLED',   'Cancelled',   80, NULL, NULL),

-- ---------------------------------------------------------------------------
-- OFFER_STATUS / ONBOARDING_STATUS (closed)
-- ---------------------------------------------------------------------------
('OFFER_STATUS', 'DRAFT',            'Draft',            10, NULL, NULL),
('OFFER_STATUS', 'PENDING_APPROVAL', 'Pending approval', 20, NULL, NULL),
('OFFER_STATUS', 'APPROVED',         'Approved',         30, NULL, NULL),
('OFFER_STATUS', 'SENT',             'Sent',             40, NULL, NULL),
('OFFER_STATUS', 'VIEWED',           'Viewed',           50, NULL, NULL),
('OFFER_STATUS', 'ACCEPTED',         'Accepted',         60, NULL, NULL),
('OFFER_STATUS', 'DECLINED',         'Declined',         70, NULL, NULL),
('OFFER_STATUS', 'EXPIRED',          'Expired',          80, NULL, NULL),
('OFFER_STATUS', 'WITHDRAWN',        'Withdrawn',        90, NULL, NULL),

('ONBOARDING_STATUS', 'NOT_STARTED',       'Not started',       10, NULL, NULL),
('ONBOARDING_STATUS', 'DOCUMENTS_PENDING', 'Documents pending', 20, NULL, NULL),
('ONBOARDING_STATUS', 'IN_PROGRESS',       'In progress',       30, NULL, NULL),
('ONBOARDING_STATUS', 'COMPLETED',         'Completed',         40, NULL, NULL),
('ONBOARDING_STATUS', 'ABANDONED',         'Abandoned',         50, NULL, NULL),

-- ---------------------------------------------------------------------------
-- SUBSCRIPTION_STATUS (closed - mirrors ck_subscriptions_status)
-- ---------------------------------------------------------------------------
('SUBSCRIPTION_STATUS', 'TRIALING',  'Trialing',  10, NULL, NULL),
('SUBSCRIPTION_STATUS', 'ACTIVE',    'Active',    20, NULL, NULL),
('SUBSCRIPTION_STATUS', 'PAST_DUE',  'Past due',  30, NULL, NULL),
('SUBSCRIPTION_STATUS', 'GRACE',     'Grace period', 40, NULL, NULL),
('SUBSCRIPTION_STATUS', 'SUSPENDED', 'Suspended', 50, NULL, NULL),
('SUBSCRIPTION_STATUS', 'CANCELLED', 'Cancelled', 60, NULL, NULL),
('SUBSCRIPTION_STATUS', 'EXPIRED',   'Expired',   70, NULL, NULL),

-- ---------------------------------------------------------------------------
-- CANDIDATE_SOURCE (open vocabulary)
-- ---------------------------------------------------------------------------
('CANDIDATE_SOURCE', 'JOB_PORTAL',  'Job portal',        10, NULL, NULL),
('CANDIDATE_SOURCE', 'LINKEDIN',    'LinkedIn',          20, NULL, NULL),
('CANDIDATE_SOURCE', 'REFERRAL',    'Employee referral', 30, NULL, NULL),
('CANDIDATE_SOURCE', 'CAREER_SITE', 'Career site',       40, NULL, NULL),
('CANDIDATE_SOURCE', 'AGENCY',      'Recruitment agency',50, NULL, NULL),
('CANDIDATE_SOURCE', 'CAMPUS',      'Campus hiring',     60, NULL, NULL),
('CANDIDATE_SOURCE', 'WALK_IN',     'Walk in',           70, NULL, NULL),
('CANDIDATE_SOURCE', 'OTHER',       'Other',            999, NULL, NULL),

-- ---------------------------------------------------------------------------
-- DOCUMENT_TYPE (closed - mirrors ck_cd_type)
-- ---------------------------------------------------------------------------
('DOCUMENT_TYPE', 'RESUME',       'Resume',        10, NULL, NULL),
('DOCUMENT_TYPE', 'COVER_LETTER', 'Cover letter',  20, NULL, NULL),
('DOCUMENT_TYPE', 'CERTIFICATE',  'Certificate',   30, NULL, NULL),
('DOCUMENT_TYPE', 'ID_PROOF',     'ID proof',      40, NULL, NULL),
('DOCUMENT_TYPE', 'PAYSLIP',      'Payslip',       50, NULL, NULL),
('DOCUMENT_TYPE', 'OFFER_LETTER', 'Offer letter',  60, NULL, NULL),
('DOCUMENT_TYPE', 'OTHER',        'Other',        999, NULL, NULL),

-- ---------------------------------------------------------------------------
-- CURRENCY
-- ---------------------------------------------------------------------------
('CURRENCY', 'INR', 'Indian Rupee',        10, NULL, NULL),
('CURRENCY', 'USD', 'US Dollar',           20, NULL, NULL),
('CURRENCY', 'EUR', 'Euro',                30, NULL, NULL),
('CURRENCY', 'GBP', 'Pound Sterling',      40, NULL, NULL),
('CURRENCY', 'AED', 'UAE Dirham',          50, NULL, NULL),
('CURRENCY', 'SGD', 'Singapore Dollar',    60, NULL, NULL),
('CURRENCY', 'AUD', 'Australian Dollar',   70, NULL, NULL),
('CURRENCY', 'CAD', 'Canadian Dollar',     80, NULL, NULL);

-- -----------------------------------------------------------------------------
-- Fail fast on an unknown list code
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_bad text;
BEGIN
    SELECT string_agg(DISTINCT t.list_code, ', ')
      INTO v_bad
      FROM tmp_lookup_entries t
      LEFT JOIN rms.lookup_lists l ON l.list_code = t.list_code
     WHERE l.id IS NULL;

    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Unknown lookup list codes: %', v_bad;
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- Apply
-- -----------------------------------------------------------------------------
INSERT INTO rms.lookup_entries
    (lookup_list_id, tenant_id, entry_code, display_name, description, numeric_value, sort_order, is_system, is_active)
SELECT l.id, NULL, t.entry_code, t.display_name, t.description, t.numeric_value, t.sort_order, TRUE, TRUE
  FROM tmp_lookup_entries t
  JOIN rms.lookup_lists l ON l.list_code = t.list_code
ON CONFLICT (lookup_list_id, entry_code) WHERE tenant_id IS NULL AND is_deleted = FALSE
DO UPDATE
   SET display_name  = EXCLUDED.display_name,
       description   = EXCLUDED.description,
       numeric_value = EXCLUDED.numeric_value,
       sort_order    = EXCLUDED.sort_order,
       is_active     = TRUE;

COMMIT;

DO $$
DECLARE
    v_row record;
BEGIN
    FOR v_row IN
        SELECT l.list_code, count(*) AS entries
          FROM rms.lookup_entries e
          JOIN rms.lookup_lists l ON l.id = e.lookup_list_id
         WHERE e.tenant_id IS NULL AND e.is_deleted = FALSE
         GROUP BY l.list_code
         ORDER BY l.list_code
    LOOP
        RAISE NOTICE 'Lookup % -> % entries', v_row.list_code, v_row.entries;
    END LOOP;
END
$$;
