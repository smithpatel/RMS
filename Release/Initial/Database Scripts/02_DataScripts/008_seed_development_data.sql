-- =============================================================================
-- 008_seed_development_data.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Deterministic sample data for local development, automated
--                tests and demos. TWO customer tenants are created on purpose
--                so cross-tenant isolation tests have something to fail against.
--
-- Run as       : rms_platform
-- Idempotent   : yes - fixed UUIDs with conflict-safe inserts
--
-- !! NEVER RUN THIS IN PRODUCTION !!
--
-- The script refuses to run unless it is explicitly opted in to:
--
--     psql -v ON_ERROR_STOP=1 -v dev_seed=yes -f 008_seed_development_data.sql
--
-- No password, password hash, OTP or token appears anywhere in this file.
-- Seeded users exist in the application database only; they have NO Cognito
-- identity and therefore cannot sign in until `npm run bootstrap:superadmin`
-- (Super Admin) or the invitation workflow (everyone else) provisions one.
--
-- Fixed identifiers
--   Platform tenant   00000000-0000-4000-8000-000000000001
--   Acme   (tenant A) 11111111-1111-4111-8111-111111111111
--   Globex (tenant B) 22222222-2222-4222-8222-222222222222
-- =============================================================================

\set ON_ERROR_STOP on

\if :{?dev_seed}
\else
    \set dev_seed no
\endif

\if :dev_seed
\else
    \echo '!! Refusing to seed development data. Re-run with -v dev_seed=yes on a local or test database.'
    \quit
\endif

SET search_path = rms, app, extensions, public;

BEGIN;

-- -----------------------------------------------------------------------------
-- Tenants
-- -----------------------------------------------------------------------------
INSERT INTO rms.tenants (id, tenant_code, display_name, tenant_type, status, login_enabled, provisioned_at)
VALUES
    ('00000000-0000-4000-8000-000000000001', 'PLATFORM', 'RMS Platform',  'PLATFORM', 'ACTIVE', TRUE, now()),
    ('11111111-1111-4111-8111-111111111111', 'ACME',     'Acme Software', 'CUSTOMER', 'ACTIVE', TRUE, now()),
    ('22222222-2222-4222-8222-222222222222', 'GLOBEX',   'Globex Labs',   'CUSTOMER', 'ACTIVE', TRUE, now())
ON CONFLICT (tenant_code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Companies
-- -----------------------------------------------------------------------------
INSERT INTO rms.companies
    (id, tenant_id, company_code, legal_name, display_name, industry, website_url,
     address_line1, city, state_province, postal_code, country_code,
     primary_contact_name, primary_contact_email, primary_contact_phone,
     default_currency_code, default_timezone, status, onboarded_at)
VALUES
    ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-000000000001',
     'PLATFORM', 'RMS Platform Operations', 'RMS Platform', 'Software', 'https://example.com',
     '1 Platform Way', 'Pune', 'Maharashtra', '411001', 'IN',
     'Platform Operations', 'platform-ops@example.com', '+91 20 0000 0000',
     'INR', 'Asia/Kolkata', 'ACTIVE', now()),

    ('11111111-1111-4111-8111-1111111111c1', '11111111-1111-4111-8111-111111111111',
     'ACME', 'Acme Software Private Limited', 'Acme Software', 'Software Services', 'https://acme.example.com',
     '42 Baner Road', 'Pune', 'Maharashtra', '411045', 'IN',
     'Priya Sharma', 'priya.sharma@acme.example.com', '+91 20 1234 5678',
     'INR', 'Asia/Kolkata', 'ACTIVE', now()),

    ('22222222-2222-4222-8222-2222222222c1', '22222222-2222-4222-8222-222222222222',
     'GLOBEX', 'Globex Labs Limited', 'Globex Labs', 'Product Engineering', 'https://globex.example.com',
     '9 Residency Road', 'Bengaluru', 'Karnataka', '560025', 'IN',
     'Arjun Rao', 'arjun.rao@globex.example.com', '+91 80 9876 5432',
     'INR', 'Asia/Kolkata', 'ACTIVE', now())
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Company settings (one per company)
-- -----------------------------------------------------------------------------
INSERT INTO rms.company_settings (tenant_id, company_id, interview_link_ttl_hours, panel_can_view_salary_default)
SELECT c.tenant_id, c.id, 72, FALSE
  FROM rms.companies c
 WHERE c.is_deleted = FALSE
   AND NOT EXISTS (
        SELECT 1 FROM rms.company_settings s
         WHERE s.tenant_id = c.tenant_id AND s.company_id = c.id AND s.is_deleted = FALSE);

-- -----------------------------------------------------------------------------
-- Subscriptions: Acme on PROFESSIONAL, Globex on TRIAL
-- -----------------------------------------------------------------------------
INSERT INTO rms.subscriptions
    (tenant_id, subscription_plan_id, status, source, current_period_start, current_period_end, activated_at, notes)
SELECT '11111111-1111-4111-8111-111111111111', p.id, 'ACTIVE', 'MANUAL',
       date_trunc('month', now()), date_trunc('month', now()) + interval '1 month', now(),
       'Seeded development subscription'
  FROM rms.subscription_plans p
 WHERE p.plan_code = 'PROFESSIONAL'
   AND NOT EXISTS (SELECT 1 FROM rms.subscriptions s
                    WHERE s.tenant_id = '11111111-1111-4111-8111-111111111111' AND s.is_deleted = FALSE);

INSERT INTO rms.subscriptions
    (tenant_id, subscription_plan_id, status, source, current_period_start, current_period_end, trial_ends_at, notes)
SELECT '22222222-2222-4222-8222-222222222222', p.id, 'TRIALING', 'MANUAL',
       now(), now() + interval '14 days', now() + interval '14 days',
       'Seeded development trial'
  FROM rms.subscription_plans p
 WHERE p.plan_code = 'TRIAL'
   AND NOT EXISTS (SELECT 1 FROM rms.subscriptions s
                    WHERE s.tenant_id = '22222222-2222-4222-8222-222222222222' AND s.is_deleted = FALSE);

-- -----------------------------------------------------------------------------
-- Users (status INVITED, no Cognito identity yet)
-- -----------------------------------------------------------------------------
INSERT INTO rms.users (id, tenant_id, email, first_name, last_name, job_title, user_type, status, is_enabled)
VALUES
    ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-000000000001',
     'superadmin@example.com', 'Platform', 'Administrator', 'Super Admin', 'EMPLOYEE', 'INVITED', TRUE),

    ('11111111-1111-4111-8111-1111111111a1', '11111111-1111-4111-8111-111111111111',
     'admin@acme.example.com',     'Priya',  'Sharma', 'Head of Talent',      'EMPLOYEE', 'INVITED', TRUE),
    ('11111111-1111-4111-8111-1111111111a2', '11111111-1111-4111-8111-111111111111',
     'recruiter@acme.example.com', 'Rahul',  'Verma',  'Senior Recruiter',    'EMPLOYEE', 'INVITED', TRUE),
    ('11111111-1111-4111-8111-1111111111a3', '11111111-1111-4111-8111-111111111111',
     'panel@acme.example.com',     'Ananya', 'Iyer',   'Principal Engineer',  'EMPLOYEE', 'INVITED', TRUE),
    ('11111111-1111-4111-8111-1111111111a4', '11111111-1111-4111-8111-111111111111',
     'hr@acme.example.com',        'Nikhil', 'Desai',  'HR Business Partner', 'EMPLOYEE', 'INVITED', TRUE),

    ('22222222-2222-4222-8222-2222222222b1', '22222222-2222-4222-8222-222222222222',
     'admin@globex.example.com',     'Arjun', 'Rao',  'Talent Director', 'EMPLOYEE', 'INVITED', TRUE),
    ('22222222-2222-4222-8222-2222222222b2', '22222222-2222-4222-8222-222222222222',
     'recruiter@globex.example.com', 'Meera', 'Nair', 'Recruiter',       'EMPLOYEE', 'INVITED', TRUE)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Memberships and role assignments
-- -----------------------------------------------------------------------------
INSERT INTO rms.user_tenant_memberships (tenant_id, user_id, membership_status, is_enabled, is_primary)
SELECT u.tenant_id, u.id, 'ACTIVE', TRUE, TRUE
  FROM rms.users u
 WHERE u.is_deleted = FALSE
   AND NOT EXISTS (
        SELECT 1 FROM rms.user_tenant_memberships m
         WHERE m.tenant_id = u.tenant_id AND m.user_id = u.id AND m.is_deleted = FALSE);

INSERT INTO rms.user_roles (tenant_id, user_id, role_id)
SELECT x.tenant_id, x.user_id, r.id
  FROM (VALUES
        ('00000000-0000-4000-8000-000000000001'::uuid, '00000000-0000-4000-8000-0000000000a1'::uuid, 'SUPER_ADMIN'),
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111a1'::uuid, 'COMPANY_ADMIN'),
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111a2'::uuid, 'RECRUITER'),
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111a3'::uuid, 'INTERVIEW_PANEL'),
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111a4'::uuid, 'HR'),
        ('22222222-2222-4222-8222-222222222222'::uuid, '22222222-2222-4222-8222-2222222222b1'::uuid, 'COMPANY_ADMIN'),
        ('22222222-2222-4222-8222-222222222222'::uuid, '22222222-2222-4222-8222-2222222222b2'::uuid, 'RECRUITER')
       ) AS x(tenant_id, user_id, role_code)
  JOIN rms.roles r ON r.role_code = x.role_code
 WHERE NOT EXISTS (
        SELECT 1 FROM rms.user_roles ur
         WHERE ur.tenant_id = x.tenant_id AND ur.user_id = x.user_id
           AND ur.role_id = r.id AND ur.is_deleted = FALSE);

-- -----------------------------------------------------------------------------
-- Job requirements
-- -----------------------------------------------------------------------------
INSERT INTO rms.job_requirements
    (id, tenant_id, job_reference_number, job_title, department, technology_entry_id,
     employment_type, work_mode, job_status, min_experience_years, max_experience_years,
     description, responsibilities, location_city, location_state, location_country_code,
     number_of_positions, min_salary, max_salary, salary_currency_code,
     opening_date, closing_date, hiring_manager_user_id, published_at)
SELECT
    '11111111-1111-4111-8111-1111111111d1', '11111111-1111-4111-8111-111111111111',
    'ACME-JOB-0001', 'Senior Node.js Engineer', 'Engineering', le.id,
    'FULL_TIME', 'HYBRID', 'OPEN', 5, 9,
    'Build and operate the multi-tenant services behind our SaaS products.',
    'Design services, review code, mentor engineers and own production quality.',
    'Pune', 'Maharashtra', 'IN',
    2, 1800000.00, 2800000.00, 'INR',
    current_date, current_date + 60, '11111111-1111-4111-8111-1111111111a1', now()
  FROM rms.lookup_entries le
  JOIN rms.lookup_lists ll ON ll.id = le.lookup_list_id AND ll.list_code = 'TECHNOLOGY'
 WHERE le.entry_code = 'NODEJS' AND le.tenant_id IS NULL
ON CONFLICT (id) DO NOTHING;

INSERT INTO rms.job_requirements
    (id, tenant_id, job_reference_number, job_title, department, technology_entry_id,
     employment_type, work_mode, job_status, min_experience_years, max_experience_years,
     description, location_city, location_country_code, number_of_positions,
     min_salary, max_salary, salary_currency_code, opening_date, published_at)
SELECT
    '22222222-2222-4222-8222-2222222222d1', '22222222-2222-4222-8222-222222222222',
    'GLBX-JOB-0001', 'React Frontend Engineer', 'Product', le.id,
    'FULL_TIME', 'REMOTE', 'OPEN', 3, 6,
    'Own the customer facing web experience.',
    'Bengaluru', 'IN', 1,
    1200000.00, 1900000.00, 'INR', current_date, now()
  FROM rms.lookup_entries le
  JOIN rms.lookup_lists ll ON ll.id = le.lookup_list_id AND ll.list_code = 'TECHNOLOGY'
 WHERE le.entry_code = 'REACT' AND le.tenant_id IS NULL
ON CONFLICT (id) DO NOTHING;

-- Salary visibility: panel may view but not change; HR may view and change.
INSERT INTO rms.job_salary_permissions
    (tenant_id, job_requirement_id, panel_can_view_salary, panel_can_update_salary,
     hr_can_view_salary, hr_can_update_salary, recruiter_can_view_salary, recruiter_can_update_salary)
SELECT j.tenant_id, j.id, TRUE, FALSE, TRUE, TRUE, TRUE, FALSE
  FROM rms.job_requirements j
 WHERE j.is_deleted = FALSE
   AND NOT EXISTS (
        SELECT 1 FROM rms.job_salary_permissions p
         WHERE p.tenant_id = j.tenant_id AND p.job_requirement_id = j.id AND p.is_deleted = FALSE);

INSERT INTO rms.job_required_skills (tenant_id, job_requirement_id, skill_name, is_mandatory, min_years, weight)
VALUES
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-1111111111d1', 'Node.js',    TRUE,  5, 10),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-1111111111d1', 'TypeScript', TRUE,  4,  9),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-1111111111d1', 'PostgreSQL', TRUE,  3,  8),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-1111111111d1', 'AWS',        FALSE, 2,  6),
    ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-2222222222d1', 'React',      TRUE,  3, 10),
    ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-2222222222d1', 'TypeScript', TRUE,  3,  9)
ON CONFLICT DO NOTHING;

INSERT INTO rms.job_recruiters (tenant_id, job_requirement_id, user_id, is_primary)
VALUES
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-1111111111d1', '11111111-1111-4111-8111-1111111111a2', TRUE),
    ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-2222222222d1', '22222222-2222-4222-8222-2222222222b2', TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO rms.job_interview_panels (tenant_id, job_requirement_id, user_id, panel_round, is_lead)
VALUES
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-1111111111d1', '11111111-1111-4111-8111-1111111111a3', 1, TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO rms.job_hr_users (tenant_id, job_requirement_id, user_id, is_primary)
VALUES
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-1111111111d1', '11111111-1111-4111-8111-1111111111a4', TRUE)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Candidates
-- -----------------------------------------------------------------------------
INSERT INTO rms.candidates
    (id, tenant_id, candidate_reference_number, first_name, last_name, email, mobile_number,
     mobile_country_code, current_company, current_position, current_ctc, expected_ctc, ctc_currency_code,
     total_experience_years, relevant_experience_years, notice_period_days, ready_to_relocate,
     preferred_locations, linkedin_url, source, candidate_status, owner_user_id,
     consent_given, consent_given_at, consent_version)
VALUES
    ('11111111-1111-4111-8111-11111111c001', '11111111-1111-4111-8111-111111111111',
     'ACME-CAND-0001', 'Sanjay', 'Kulkarni', 'sanjay.kulkarni@example.com', '+91 98200 11111',
     '+91', 'Initech', 'Senior Software Engineer', 1900000.00, 2600000.00, 'INR',
     7.5, 6.0, 60, TRUE,
     ARRAY['Pune', 'Bengaluru'], 'https://www.linkedin.com/in/example-sanjay', 'LINKEDIN', 'ACTIVE',
     '11111111-1111-4111-8111-1111111111a2', TRUE, now(), 'v1'),

    ('11111111-1111-4111-8111-11111111c002', '11111111-1111-4111-8111-111111111111',
     'ACME-CAND-0002', 'Divya', 'Menon', 'divya.menon@example.com', '+91 98200 22222',
     '+91', 'Umbrella Systems', 'Lead Engineer', 2200000.00, 3000000.00, 'INR',
     9.0, 7.5, 30, FALSE,
     ARRAY['Pune'], NULL, 'REFERRAL', 'SCREENING',
     '11111111-1111-4111-8111-1111111111a2', TRUE, now(), 'v1'),

    ('22222222-2222-4222-8222-22222222c001', '22222222-2222-4222-8222-222222222222',
     'GLBX-CAND-0001', 'Farhan', 'Qureshi', 'farhan.qureshi@example.com', '+91 98200 33333',
     '+91', 'Soylent Corp', 'Frontend Engineer', 1300000.00, 1800000.00, 'INR',
     4.0, 4.0, 15, TRUE,
     ARRAY['Bengaluru', 'Remote'], NULL, 'JOB_PORTAL', 'ACTIVE',
     '22222222-2222-4222-8222-2222222222b2', TRUE, now(), 'v1')
ON CONFLICT (id) DO NOTHING;

INSERT INTO rms.candidate_skills (tenant_id, candidate_id, skill_name, experience_years, proficiency_level, is_primary)
VALUES
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111c001', 'Node.js',    6.0, 'ADVANCED',     TRUE),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111c001', 'TypeScript', 5.0, 'ADVANCED',     FALSE),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111c001', 'PostgreSQL', 4.0, 'INTERMEDIATE', FALSE),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111c002', 'Node.js',    7.0, 'EXPERT',       TRUE),
    ('22222222-2222-4222-8222-222222222222', '22222222-2222-4222-8222-22222222c001', 'React',      4.0, 'ADVANCED',     TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO rms.candidate_job_applications
    (id, tenant_id, candidate_id, job_requirement_id, application_reference_number,
     application_status, current_stage, assigned_recruiter_user_id, assigned_hr_user_id)
VALUES
    ('11111111-1111-4111-8111-11111111e001', '11111111-1111-4111-8111-111111111111',
     '11111111-1111-4111-8111-11111111c001', '11111111-1111-4111-8111-1111111111d1',
     'ACME-APP-0001', 'SHORTLISTED', 'ASSESSMENT',
     '11111111-1111-4111-8111-1111111111a2', '11111111-1111-4111-8111-1111111111a4'),

    ('22222222-2222-4222-8222-22222222e001', '22222222-2222-4222-8222-222222222222',
     '22222222-2222-4222-8222-22222222c001', '22222222-2222-4222-8222-2222222222d1',
     'GLBX-APP-0001', 'APPLIED', 'SCREENING',
     '22222222-2222-4222-8222-2222222222b2', NULL)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Question bank (Acme only, so Globex can prove it cannot see it)
-- -----------------------------------------------------------------------------
INSERT INTO rms.question_bank
    (id, tenant_id, question_code, question_text, question_type, technology_entry_id,
     category, difficulty_level, rating_type, max_score, timer_seconds, max_video_seconds,
     auto_scored, reviewer_explanation, created_by)
SELECT v.id::uuid, '11111111-1111-4111-8111-111111111111', v.code, v.qtext, v.qtype, le.id,
       'Backend', v.difficulty, v.rating, v.score, v.timer, v.video_seconds, v.auto, v.explanation,
       '11111111-1111-4111-8111-1111111111a3'
  FROM (VALUES
        ('11111111-1111-4111-8111-11111111f001', 'ACME-Q-0001',
         'Which Node.js API avoids blocking the event loop while hashing a password?',
         'SINGLE_CHOICE', 'MEDIUM', 'CORRECT_INCORRECT', 2.00, 60, NULL::integer, TRUE,
         'Looking for awareness of the libuv threadpool and the asynchronous variants.'),
        ('11111111-1111-4111-8111-11111111f002', 'ACME-Q-0002',
         'Select every statement that is true about PostgreSQL Row-Level Security.',
         'MULTIPLE_CHOICE', 'HARD', 'CORRECT_INCORRECT', 3.00, 120, NULL::integer, TRUE,
         'Candidate should know that ENABLE exempts the table owner and FORCE does not.'),
        ('11111111-1111-4111-8111-11111111f003', 'ACME-Q-0003',
         'Describe how you would design tenant isolation for a multi-tenant SaaS API.',
         'DESCRIPTIVE', 'HARD', 'ONE_TO_FIVE', 5.00, 600, NULL::integer, FALSE,
         'Look for defence in depth: token claims, request scoping and database policies.'),
        ('11111111-1111-4111-8111-11111111f004', 'ACME-Q-0004',
         'Record a two minute walkthrough of a production incident you handled end to end.',
         'VIDEO_RECORDING', 'MEDIUM', 'ONE_TO_FIVE', 5.00, 180, 180, FALSE,
         'Assess structure, ownership and communication clarity.')
       ) AS v(id, code, qtext, qtype, difficulty, rating, score, timer, video_seconds, auto, explanation)
  JOIN rms.lookup_entries le ON le.entry_code = 'NODEJS' AND le.tenant_id IS NULL
  JOIN rms.lookup_lists  ll ON ll.id = le.lookup_list_id AND ll.list_code = 'TECHNOLOGY'
ON CONFLICT (id) DO NOTHING;

INSERT INTO rms.question_options (id, tenant_id, question_id, option_label, option_text, display_order)
VALUES
    ('11111111-1111-4111-8111-1111aaaa0001', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f001', 'A', 'crypto.pbkdf2Sync', 1),
    ('11111111-1111-4111-8111-1111aaaa0002', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f001', 'B', 'crypto.pbkdf2 with a callback', 2),
    ('11111111-1111-4111-8111-1111aaaa0003', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f001', 'C', 'JSON.stringify', 3),
    ('11111111-1111-4111-8111-1111aaaa0004', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f001', 'D', 'process.nextTick', 4),

    ('11111111-1111-4111-8111-1111aaaa0011', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f002', 'A', 'ENABLE ROW LEVEL SECURITY still exempts the table owner', 1),
    ('11111111-1111-4111-8111-1111aaaa0012', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f002', 'B', 'FORCE ROW LEVEL SECURITY also applies to the table owner', 2),
    ('11111111-1111-4111-8111-1111aaaa0013', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f002', 'C', 'A table with RLS enabled and no policy denies all access', 3),
    ('11111111-1111-4111-8111-1111aaaa0014', '11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f002', 'D', 'RLS removes the need for GRANT statements', 4)
ON CONFLICT (id) DO NOTHING;

INSERT INTO rms.question_correct_options (tenant_id, question_id, question_option_id, score_weight)
VALUES
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f001', '11111111-1111-4111-8111-1111aaaa0002', 1.00),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f002', '11111111-1111-4111-8111-1111aaaa0011', 1.00),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f002', '11111111-1111-4111-8111-1111aaaa0012', 1.00),
    ('11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-11111111f002', '11111111-1111-4111-8111-1111aaaa0013', 1.00)
ON CONFLICT DO NOTHING;

-- -----------------------------------------------------------------------------
-- Question set and its first (published, immutable) version
-- -----------------------------------------------------------------------------
INSERT INTO rms.question_sets
    (id, tenant_id, set_code, name, description, technology_entry_id, experience_level_entry_id, status, latest_version_number)
SELECT '11111111-1111-4111-8111-1111111111e1', '11111111-1111-4111-8111-111111111111',
       'ACME-SET-NODE-SR', 'Senior Node.js Assessment',
       'Mixed assessment: multiple choice, descriptive and one video answer.',
       tech.id, exp.id, 'DRAFT', 0
  FROM rms.lookup_entries tech
  JOIN rms.lookup_lists   tl  ON tl.id = tech.lookup_list_id AND tl.list_code = 'TECHNOLOGY'
  JOIN rms.lookup_entries exp ON exp.entry_code = 'SENIOR' AND exp.tenant_id IS NULL
  JOIN rms.lookup_lists   el  ON el.id = exp.lookup_list_id AND el.list_code = 'EXPERIENCE_LEVEL'
 WHERE tech.entry_code = 'NODEJS' AND tech.tenant_id IS NULL
ON CONFLICT (id) DO NOTHING;

INSERT INTO rms.question_set_versions
    (id, tenant_id, question_set_id, version_number, status, time_limit_minutes,
     navigation_mode, shuffle_options, allow_resume, instructions)
VALUES
    ('11111111-1111-4111-8111-1111111111f1', '11111111-1111-4111-8111-111111111111',
     '11111111-1111-4111-8111-1111111111e1', 1, 'DRAFT', 45,
     'ONE_AT_A_TIME', TRUE, TRUE,
     'Answer every question. Each question has its own timer. Your progress is saved automatically.')
ON CONFLICT (id) DO NOTHING;

-- The published-set guard trigger fires BEFORE INSERT, i.e. before ON CONFLICT
-- is evaluated, so re-running this script would raise once the version is
-- PUBLISHED. The DRAFT check keeps the insert genuinely idempotent.
INSERT INTO rms.question_set_questions
    (tenant_id, question_set_version_id, question_id, display_order, points, is_mandatory, section_name)
SELECT q.tenant_id, q.version_id, q.question_id, q.display_order, q.points, TRUE, q.section_name
  FROM (VALUES
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111f1'::uuid, '11111111-1111-4111-8111-11111111f001'::uuid, 1, 2.00::numeric(6,2), 'Fundamentals'),
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111f1'::uuid, '11111111-1111-4111-8111-11111111f002'::uuid, 2, 3.00::numeric(6,2), 'Fundamentals'),
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111f1'::uuid, '11111111-1111-4111-8111-11111111f003'::uuid, 3, 5.00::numeric(6,2), 'Design'),
        ('11111111-1111-4111-8111-111111111111'::uuid, '11111111-1111-4111-8111-1111111111f1'::uuid, '11111111-1111-4111-8111-11111111f004'::uuid, 4, 5.00::numeric(6,2), 'Communication')
       ) AS q(tenant_id, version_id, question_id, display_order, points, section_name)
 WHERE EXISTS (
        SELECT 1 FROM rms.question_set_versions qsv
         WHERE qsv.id = q.version_id AND qsv.status = 'DRAFT')
ON CONFLICT DO NOTHING;

-- trg_qsq_recalc_totals has already maintained total_questions and total_score.
UPDATE rms.question_set_versions
   SET status       = 'PUBLISHED',
       published_at = now(),
       published_by = '11111111-1111-4111-8111-1111111111a3'
 WHERE id = '11111111-1111-4111-8111-1111111111f1'
   AND status = 'DRAFT';

UPDATE rms.question_sets
   SET status                = 'PUBLISHED',
       current_version_id    = '11111111-1111-4111-8111-1111111111f1',
       latest_version_number = 1
 WHERE id = '11111111-1111-4111-8111-1111111111e1'
   AND status = 'DRAFT';

UPDATE rms.job_requirements
   SET default_question_set_version_id = '11111111-1111-4111-8111-1111111111f1'
 WHERE id = '11111111-1111-4111-8111-1111111111d1'
   AND default_question_set_version_id IS NULL;

COMMIT;

-- -----------------------------------------------------------------------------
-- Summary
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tenants integer;
    v_users   integer;
    v_jobs    integer;
    v_cands   integer;
BEGIN
    SELECT count(*) INTO v_tenants FROM rms.tenants          WHERE is_deleted = FALSE;
    SELECT count(*) INTO v_users   FROM rms.users            WHERE is_deleted = FALSE;
    SELECT count(*) INTO v_jobs    FROM rms.job_requirements WHERE is_deleted = FALSE;
    SELECT count(*) INTO v_cands   FROM rms.candidates       WHERE is_deleted = FALSE;

    RAISE NOTICE 'Development seed complete: % tenants, % users, % jobs, % candidates.',
                 v_tenants, v_users, v_jobs, v_cands;
    RAISE NOTICE 'No seeded user can sign in yet. Run "npm run bootstrap:superadmin" to provision the Cognito identity for superadmin@example.com.';
END
$$;
