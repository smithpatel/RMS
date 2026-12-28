-- =============================================================================
-- 001_grant_company_admin_candidate_create.sql
-- -----------------------------------------------------------------------------
-- Grant company administrators candidate creation within their tenant.
-- Idempotent: yes
-- Run as: rms_platform
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

BEGIN;

INSERT INTO rms.role_permissions (role_id, permission_id)
SELECT r.id, p.id
  FROM rms.roles r
  CROSS JOIN rms.permissions p
 WHERE r.role_code = 'COMPANY_ADMIN'
   AND p.permission_code = 'candidate.create'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
