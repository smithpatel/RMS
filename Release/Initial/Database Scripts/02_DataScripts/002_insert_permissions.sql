-- =============================================================================
-- 002_insert_permissions.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Seed the permission vocabulary enforced by the NestJS
--                PermissionGuard. These codes are the single source of truth
--                for @RequirePermissions(...) decorators.
-- Run as       : rms_platform
-- Idempotent   : yes - conflict-safe on permission_code
--
-- Column meaning
--   is_sensitive        every successful use is written to rms.audit_logs with
--                       is_sensitive_access = TRUE.
--   requires_assignment holding the permission is NOT sufficient; the user must
--                       also be assigned to the specific job (job_recruiters /
--                       job_interview_panels / job_hr_users) or own the
--                       candidate record. Enforced by the resource policies.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

INSERT INTO rms.permissions (permission_code, resource, action, display_name, description, is_sensitive, requires_assignment)
VALUES
    -- ---- Company / tenant -------------------------------------------------
    ('company.create',             'company',      'create',         'Create company',                'Create a new tenant and its company profile.',                           TRUE,  FALSE),
    ('company.read',               'company',      'read',           'View company',                  'View company profile and configuration.',                                FALSE, FALSE),
    ('company.update',             'company',      'update',         'Update company',                'Update company details, address and contacts.',                          FALSE, FALSE),
    ('company.delete',             'company',      'delete',         'Soft delete company',           'Soft delete a company and its tenant without destroying data.',          TRUE,  FALSE),
    ('company.restore',            'company',      'restore',        'Restore company',               'Restore a previously soft-deleted company.',                             TRUE,  FALSE),
    ('company.disable',            'company',      'disable',        'Disable company',               'Suspend a company so its users cannot operate.',                         TRUE,  FALSE),
    ('company.enable_login',       'company',      'enable_login',   'Toggle company login',          'Enable or disable tenant-wide login and API access.',                    TRUE,  FALSE),
    ('company.upload_logo',        'company',      'upload_logo',    'Upload company logo',           'Upload or replace the company logo asset.',                              FALSE, FALSE),
    ('company.manage_settings',    'company',      'manage_settings','Manage company settings',       'Change interview, retention and default salary-visibility settings.',    FALSE, FALSE),

    -- ---- Users ------------------------------------------------------------
    ('user.create',                'user',         'create',         'Create user',                   'Create a user and provision the matching Cognito identity.',             FALSE, FALSE),
    ('user.read',                  'user',         'read',           'View users',                    'List and view users within the tenant.',                                 FALSE, FALSE),
    ('user.update',                'user',         'update',         'Update user',                   'Update user profile details.',                                           FALSE, FALSE),
    ('user.delete',                'user',         'delete',         'Soft delete user',              'Soft delete a user.',                                                    TRUE,  FALSE),
    ('user.disable',               'user',         'disable',        'Enable or disable user',        'Enable or disable a user in the application and in Cognito.',            TRUE,  FALSE),
    ('user.assign_role',           'user',         'assign_role',    'Assign roles',                  'Grant or revoke roles for a user inside the tenant.',                    TRUE,  FALSE),
    ('user.reset_password',        'user',         'reset_password', 'Reset password',                'Trigger a Cognito administrative password reset. No password is ever read or stored.', TRUE, FALSE),

    -- ---- Jobs -------------------------------------------------------------
    ('job.create',                 'job',          'create',         'Create job requirement',        'Create a job requisition.',                                              FALSE, FALSE),
    ('job.read',                   'job',          'read',           'View jobs',                     'List and view job requirements.',                                        FALSE, FALSE),
    ('job.update',                 'job',          'update',         'Update job requirement',        'Update job requisition details and status.',                             FALSE, FALSE),
    ('job.delete',                 'job',          'delete',         'Soft delete job',               'Soft delete a job requisition.',                                         TRUE,  FALSE),
    ('job.assign_recruiter',       'job',          'assign_recruiter','Assign recruiters',            'Assign or remove recruiters on a job.',                                  FALSE, FALSE),
    ('job.assign_panel',           'job',          'assign_panel',   'Assign interview panel',        'Assign or remove interview panel members on a job.',                     FALSE, FALSE),
    ('job.assign_hr',              'job',          'assign_hr',      'Assign HR',                     'Assign or remove HR users on a job.',                                    FALSE, FALSE),
    ('job.configure_salary_access','job',          'configure_salary_access','Configure salary access','Set which roles may view or update salary for a job.',                  TRUE,  FALSE),

    -- ---- Candidates -------------------------------------------------------
    ('candidate.create',           'candidate',    'create',         'Create candidate',              'Add a candidate record.',                                                FALSE, FALSE),
    ('candidate.read',             'candidate',    'read',           'View candidates',               'List and view candidate records.',                                       FALSE, TRUE),
    ('candidate.update',           'candidate',    'update',         'Update candidate',              'Update candidate details and documents.',                                FALSE, TRUE),
    ('candidate.delete',           'candidate',    'delete',         'Soft delete candidate',         'Soft delete a candidate record.',                                        TRUE,  TRUE),
    ('candidate.assign_job',       'candidate',    'assign_job',     'Assign candidate to job',       'Create a candidate job application.',                                    FALSE, TRUE),
    ('candidate.send_interview',   'candidate',    'send_interview', 'Send interview invitation',     'Issue, resend or revoke an interview access link.',                      TRUE,  TRUE),
    ('candidate.view_result',      'candidate',    'view_result',    'View candidate results',        'View assessment scores and evaluation outcomes.',                        FALSE, TRUE),

    -- ---- Question bank ----------------------------------------------------
    ('question.create',            'question',     'create',         'Create question',               'Author a question in the question bank.',                                FALSE, FALSE),
    ('question.read',              'question',     'read',           'View questions',                'Browse the question bank. Never exposes the answer key to candidates.',  FALSE, FALSE),
    ('question.update',            'question',     'update',         'Update question',               'Edit a question. Historical interviews keep their snapshot.',            FALSE, FALSE),
    ('question.delete',            'question',     'delete',         'Soft delete question',          'Soft delete a question.',                                                FALSE, FALSE),

    -- ---- Question sets ----------------------------------------------------
    ('question_set.create',        'question_set', 'create',         'Create question set',           'Create a draft question set.',                                           FALSE, FALSE),
    ('question_set.read',          'question_set', 'read',           'View question sets',            'List and preview question sets.',                                        FALSE, FALSE),
    ('question_set.update',        'question_set', 'update',         'Update question set',           'Edit a DRAFT question set version.',                                     FALSE, FALSE),
    ('question_set.publish',       'question_set', 'publish',        'Publish question set',          'Publish an immutable question set version.',                             FALSE, FALSE),
    ('question_set.clone',         'question_set', 'clone',          'Clone question set',            'Clone an existing question set into a new draft.',                       FALSE, FALSE),
    ('question_set.retire',        'question_set', 'retire',         'Retire question set',           'Retire a published question set version.',                               FALSE, FALSE),

    -- ---- Interviews -------------------------------------------------------
    ('interview.start',            'interview',    'start',          'Start interview',               'Begin an assessment session. Held by the CANDIDATE role only.',          FALSE, FALSE),
    ('interview.submit',           'interview',    'submit',         'Submit interview',              'Submit answers. Held by the CANDIDATE role only.',                       FALSE, FALSE),
    ('interview.review',           'interview',    'review',         'Review interview',              'Read candidate answers, including video responses.',                     FALSE, TRUE),
    ('interview.evaluate',         'interview',    'evaluate',       'Evaluate interview',            'Score answers and record an approve or reject decision.',                TRUE,  TRUE),
    ('interview.revoke',           'interview',    'revoke',         'Revoke interview link',         'Revoke an unused or compromised interview access token.',                TRUE,  TRUE),

    -- ---- Salary -----------------------------------------------------------
    ('salary.view',                'salary',       'view',           'View salary',                   'View salary ranges and CTC values. Also gated per job by job_salary_permissions.', TRUE, TRUE),
    ('salary.update',              'salary',       'update',         'Update salary',                 'Change salary ranges, recommended salary or offered CTC.',               TRUE,  TRUE),

    -- ---- Offers -----------------------------------------------------------
    ('offer.create',               'offer',        'create',         'Create offer letter',           'Prepare and preview an offer letter.',                                   TRUE,  TRUE),
    ('offer.view',                 'offer',        'view',           'View offer letters',            'List and read offer letters.',                                           TRUE,  TRUE),
    ('offer.send',                 'offer',        'send',           'Send offer letter',             'Generate the PDF and send the offer to the candidate.',                  TRUE,  TRUE),
    ('offer.update_status',        'offer',        'update_status',  'Update offer status',           'Record acceptance, decline, expiry, withdrawal or onboarding progress.', TRUE, TRUE),

    -- ---- Reporting / platform --------------------------------------------
    ('report.view',                'report',       'view',           'View reports',                  'Access dashboards and recruitment reports.',                             FALSE, FALSE),
    ('audit.view',                 'audit',        'view',           'View audit trail',              'Read the tenant audit log.',                                             TRUE,  FALSE),
    ('audit.export',               'audit',        'export',         'Export audit trail',            'Export the audit log. Gated by the AUDIT_EXPORT entitlement.',           TRUE,  FALSE),
    ('lookup.manage',              'lookup',       'manage',         'Manage lookup entries',         'Add tenant specific technologies and other open vocabulary entries.',    FALSE, FALSE),
    ('subscription.manage',        'subscription', 'manage',         'Manage subscriptions',          'Assign plans, change status and reconcile Stripe state.',                TRUE,  FALSE),
    ('entitlement.manage',         'entitlement',  'manage',         'Manage entitlements',           'Apply tenant specific feature overrides.',                               TRUE,  FALSE),
    ('file.upload',                'file',         'upload',         'Upload files',                  'Request a presigned upload URL.',                                        FALSE, FALSE),
    ('file.download',              'file',         'download',       'Download files',                'Request a presigned download URL for a permitted asset.',                FALSE, TRUE)
ON CONFLICT (permission_code) DO UPDATE
   SET resource            = EXCLUDED.resource,
       action              = EXCLUDED.action,
       display_name        = EXCLUDED.display_name,
       description         = EXCLUDED.description,
       is_sensitive        = EXCLUDED.is_sensitive,
       requires_assignment = EXCLUDED.requires_assignment;

DO $$
DECLARE
    v_count integer;
BEGIN
    SELECT count(*) INTO v_count FROM rms.permissions;
    RAISE NOTICE 'Permissions seeded (% total).', v_count;
END
$$;
