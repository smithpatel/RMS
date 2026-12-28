-- =============================================================================
-- 001_add_employee_id_to_users.sql
-- -----------------------------------------------------------------------------
-- Add an optional employee identifier for tenant users.
-- Idempotent: yes
-- Run as: rms_migrator
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

BEGIN;

ALTER TABLE rms.users
  ADD COLUMN IF NOT EXISTS employee_id TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_employee_id
    ON rms.users (tenant_id, upper(btrim(employee_id)))
    WHERE employee_id IS NOT NULL AND is_deleted = FALSE;

COMMIT;
