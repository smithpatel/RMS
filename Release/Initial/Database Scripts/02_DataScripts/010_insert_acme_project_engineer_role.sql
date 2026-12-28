-- =============================================================================
-- 010_insert_acme_project_engineer_role.sql
-- -----------------------------------------------------------------------------
-- Adds the Acme Software Project Engineer role for local/demo data.
-- Idempotent: yes - fixed identifiers with conflict-safe inserts.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

BEGIN;

INSERT INTO rms.job_requirements
    (id, tenant_id, job_reference_number, job_title, department,
     employment_type, work_mode, job_status, min_experience_years,
     max_experience_years, description, responsibilities, qualifications,
     location_city, location_state, location_country_code, number_of_positions,
     opening_date, hiring_manager_user_id, published_at)
VALUES
    ('11111111-1111-4111-8111-1111111111d2',
     '11111111-1111-4111-8111-111111111111',
     'ACME-JOB-0002',
     'Project Engineer',
     'Engineering',
     'FULL_TIME',
     'HYBRID',
     'OPEN',
     3,
     7,
     'Plan and deliver engineering projects from technical discovery through production release.',
     'Coordinate project milestones, manage technical risks, review designs, and partner with engineering and product teams.',
     'Bachelor degree in engineering or a related discipline with experience delivering software or infrastructure projects.',
     'Pune',
     'Maharashtra',
     'IN',
     1,
     current_date,
     '11111111-1111-4111-8111-1111111111a1',
     now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO rms.job_recruiters
    (tenant_id, job_requirement_id, user_id, is_primary)
VALUES
    ('11111111-1111-4111-8111-111111111111',
     '11111111-1111-4111-8111-1111111111d2',
     '11111111-1111-4111-8111-1111111111a2',
     TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO rms.job_salary_permissions
    (tenant_id, job_requirement_id, panel_can_view_salary,
     panel_can_update_salary, hr_can_view_salary, hr_can_update_salary,
     recruiter_can_view_salary, recruiter_can_update_salary)
VALUES
    ('11111111-1111-4111-8111-111111111111',
     '11111111-1111-4111-8111-1111111111d2',
     FALSE, FALSE, TRUE, TRUE, FALSE, FALSE)
ON CONFLICT DO NOTHING;

COMMIT;
