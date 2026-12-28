-- =============================================================================
-- 003_create_schemas.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Create the application schemas and lock down `public`.
-- Run as       : rms_migrator (inherits rms_owner)
-- Connect to   : the `rms` database
-- Idempotent   : yes
--
-- Schema layout
--   rms         : every application table, owned by rms_owner.
--   app         : security helper functions (tenant context, triggers).
--                 Kept separate from `rms` so that table-level grants can never
--                 accidentally expose or replace a security-definer function.
--   extensions  : third-party extension objects (created in script 002).
--   public      : intentionally left empty and non-writable.
-- =============================================================================

\set ON_ERROR_STOP on

CREATE SCHEMA IF NOT EXISTS rms AUTHORIZATION rms_owner;
COMMENT ON SCHEMA rms IS 'RMS application tables. All tenant-owned tables live here and are protected by Row-Level Security.';

CREATE SCHEMA IF NOT EXISTS app AUTHORIZATION rms_owner;
COMMENT ON SCHEMA app IS 'RMS security and trigger helper functions. Only rms_owner may create objects here.';

-- -----------------------------------------------------------------------------
-- Harden `public`
-- -----------------------------------------------------------------------------
-- PostgreSQL 15+ already removes the PUBLIC CREATE privilege; this repeats it
-- so the script is safe on PostgreSQL 13/14 instances too.
-- -----------------------------------------------------------------------------
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
REVOKE ALL   ON SCHEMA public FROM PUBLIC;
GRANT  USAGE ON SCHEMA public TO rms_app, rms_platform, rms_readonly, rms_migrator;

-- -----------------------------------------------------------------------------
-- Usage grants
-- -----------------------------------------------------------------------------
-- USAGE only. Table-level privileges are granted in 011_create_database_roles.sql.
-- No role other than rms_owner may CREATE inside `rms` or `app`.
-- -----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA rms TO rms_app, rms_platform, rms_readonly;
GRANT USAGE ON SCHEMA app TO rms_app, rms_platform, rms_readonly;

REVOKE CREATE ON SCHEMA rms FROM PUBLIC, rms_app, rms_platform, rms_readonly;
REVOKE CREATE ON SCHEMA app FROM PUBLIC, rms_app, rms_platform, rms_readonly;

-- -----------------------------------------------------------------------------
-- Release ledger
-- -----------------------------------------------------------------------------
-- Records which manually reviewed release scripts have been applied, and the
-- SHA-256 of each file.  `npm run db:release` refuses to re-run a script whose
-- checksum has changed, which is what keeps the hand-written release scripts
-- and the Prisma migration history from silently diverging.
-- See Documentation/database.md ("Single source of truth").
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS rms.release_script_history (
    id              UUID        NOT NULL DEFAULT gen_random_uuid(),
    release_name    TEXT        NOT NULL,
    script_folder   TEXT        NOT NULL,
    script_name     TEXT        NOT NULL,
    checksum_sha256 TEXT        NOT NULL,
    applied_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    applied_by      TEXT        NOT NULL DEFAULT current_user,
    duration_ms     INTEGER     NULL,
    CONSTRAINT pk_release_script_history PRIMARY KEY (id),
    CONSTRAINT uq_release_script_history UNIQUE (release_name, script_folder, script_name)
);

COMMENT ON TABLE rms.release_script_history IS
    'Applied release scripts with checksums. Platform-global by design: it describes the schema itself, not tenant data, so it carries no tenant_id and no RLS policy.';
