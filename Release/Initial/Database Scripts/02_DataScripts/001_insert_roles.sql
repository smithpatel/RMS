-- =============================================================================
-- 001_insert_roles.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the six platform roles.
-- Run as       : rms_platform   (tenant tables are FORCE RLS; the platform role
--                                holds the permissive catalogue policy)
-- Idempotent   : yes - conflict-safe on the natural key role_code
--
-- Role codes are referenced verbatim by the application and by the
-- ck_roles_code check constraint. They must never be renamed.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

INSERT INTO rms.roles (role_code, display_name, description, scope, is_system, is_assignable, sort_order)
VALUES
    ('SUPER_ADMIN',     'Super Admin',
     'Platform administrator. Manages companies, Company Admins, subscriptions and entitlements across every tenant.',
     'PLATFORM', TRUE, TRUE, 10),

    ('COMPANY_ADMIN',   'Company Admin',
     'Administrator of a single company. Manages users, roles, job requirements and salary visibility inside that company only.',
     'TENANT',   TRUE, TRUE, 20),

    ('RECRUITER',       'Recruiter',
     'Manages candidates, assigns them to jobs and issues interview invitations.',
     'TENANT',   TRUE, TRUE, 30),

    ('INTERVIEW_PANEL', 'Interview Panel',
     'Authors questions and question sets, reviews candidate answers and records evaluations and decisions.',
     'TENANT',   TRUE, TRUE, 40),

    ('HR',              'HR',
     'Reviews assessment outcomes, prepares and sends offer letters and tracks onboarding.',
     'TENANT',   TRUE, TRUE, 50),

    ('CANDIDATE',       'Candidate',
     'Accesses an assessment through a short-lived interview link. Assigned implicitly by the platform, never by an administrator.',
     'TENANT',   TRUE, FALSE, 60)
ON CONFLICT (role_code) DO UPDATE
   SET display_name  = EXCLUDED.display_name,
       description   = EXCLUDED.description,
       scope         = EXCLUDED.scope,
       is_system     = EXCLUDED.is_system,
       is_assignable = EXCLUDED.is_assignable,
       sort_order    = EXCLUDED.sort_order;

-- -----------------------------------------------------------------------------
-- Verification
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_count integer;
BEGIN
    SELECT count(*) INTO v_count
      FROM rms.roles
     WHERE role_code IN ('SUPER_ADMIN', 'COMPANY_ADMIN', 'RECRUITER', 'INTERVIEW_PANEL', 'HR', 'CANDIDATE');

    IF v_count <> 6 THEN
        RAISE EXCEPTION 'Expected 6 system roles, found %', v_count;
    END IF;

    RAISE NOTICE 'Roles seeded (%).', v_count;
END
$$;
