-- =============================================================================
-- 001_create_database.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Create the cluster-level objects for the RMS platform:
--                the database itself and the five database ROLES.
--
-- IMPORTANT    : Roles in PostgreSQL are CLUSTER-level objects, therefore they
--                are created here (before any database object references them).
--                Script 011 grants privileges to these roles and hardens their
--                attributes - it is the authoritative script for PRIVILEGES.
--
-- Run as       : a cluster superuser (or a role with CREATEDB + CREATEROLE)
-- Connect to   : the `postgres` maintenance database
-- Idempotent   : yes (roles and database are created only when absent)
--
-- Passwords are NEVER hard-coded here. Supply them as psql variables:
--
--   psql -v ON_ERROR_STOP=1 \
--        -v owner_password="$RMS_OWNER_PASSWORD" \
--        -v app_password="$RMS_APP_PASSWORD" \
--        -v platform_password="$RMS_PLATFORM_PASSWORD" \
--        -v migrator_password="$RMS_MIGRATOR_PASSWORD" \
--        -f 001_create_database.sql
--
-- In AWS the values originate from Secrets Manager and are injected by the
-- deployment pipeline; they are never written to source control.
--
-- NOTE ON STYLE
--   Role creation deliberately uses `\gexec` rather than a DO block. psql does
--   NOT interpolate :'variables' inside dollar-quoted strings, so a DO block
--   would receive the literal text `:'migrator_password'` and fail. Building
--   the statement with format(..., %L) in plain SQL and piping it through
--   \gexec keeps the password a properly quoted literal that never appears in
--   the script itself.
-- =============================================================================

\set ON_ERROR_STOP on

-- -----------------------------------------------------------------------------
-- Preconditions
-- -----------------------------------------------------------------------------
\if :{?owner_password}
\else
    \echo 'ERROR: -v owner_password=... is required'
    \quit
\endif
\if :{?app_password}
\else
    \echo 'ERROR: -v app_password=... is required'
    \quit
\endif
\if :{?platform_password}
\else
    \echo 'ERROR: -v platform_password=... is required'
    \quit
\endif
\if :{?migrator_password}
\else
    \echo 'ERROR: -v migrator_password=... is required'
    \quit
\endif

-- -----------------------------------------------------------------------------
-- Roles
-- -----------------------------------------------------------------------------
-- rms_owner     : owns all schemas/tables. NOLOGIN. Not used by the application.
-- rms_migrator  : member of rms_owner, LOGIN, used by CI to apply DDL.
-- rms_app       : ordinary runtime API role. NOBYPASSRLS. Fully tenant-scoped.
-- rms_platform  : privileged platform role for Super Admin / identity
--                 resolution. NOT BYPASSRLS - it is granted dedicated,
--                 explicitly declared RLS policies in script 010.
-- rms_readonly  : reporting / break-glass read access. NOBYPASSRLS.
-- -----------------------------------------------------------------------------

SELECT 'CREATE ROLE rms_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS'
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rms_owner')
\gexec

SELECT format(
    'CREATE ROLE rms_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT NOBYPASSRLS PASSWORD %L',
    :'migrator_password')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rms_migrator')
\gexec

SELECT format(
    'CREATE ROLE rms_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT NOBYPASSRLS PASSWORD %L',
    :'app_password')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rms_app')
\gexec

SELECT format(
    'CREATE ROLE rms_platform LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT NOBYPASSRLS PASSWORD %L',
    :'platform_password')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rms_platform')
\gexec

SELECT format(
    'CREATE ROLE rms_readonly LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE INHERIT NOBYPASSRLS PASSWORD %L',
    :'owner_password')
 WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rms_readonly')
\gexec

-- rms_migrator performs DDL as rms_owner so every object has a single owner.
GRANT rms_owner TO rms_migrator;

-- -----------------------------------------------------------------------------
-- Database
-- -----------------------------------------------------------------------------
-- CREATE DATABASE cannot run inside a transaction block or a DO block, so it is
-- also driven through \gexec.
-- -----------------------------------------------------------------------------
SELECT 'CREATE DATABASE rms OWNER rms_owner ENCODING ''UTF8'' LC_COLLATE ''C'' LC_CTYPE ''C'' TEMPLATE template0'
 WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'rms')
\gexec

-- Revoke the default PUBLIC CONNECT privilege; connection rights are granted
-- explicitly below and table privileges in 011_create_database_roles.sql.
REVOKE ALL ON DATABASE rms FROM PUBLIC;

GRANT CONNECT ON DATABASE rms TO rms_owner;
GRANT CONNECT ON DATABASE rms TO rms_migrator;
GRANT CONNECT ON DATABASE rms TO rms_app;
GRANT CONNECT ON DATABASE rms TO rms_platform;
GRANT CONNECT ON DATABASE rms TO rms_readonly;

-- TEMPORARY is required by the release data scripts, which stage their declared
-- matrices in temp tables before reconciling them.
GRANT TEMPORARY ON DATABASE rms TO rms_migrator, rms_platform;

-- -----------------------------------------------------------------------------
-- Per-role safety defaults
-- -----------------------------------------------------------------------------
ALTER ROLE rms_app      IN DATABASE rms SET statement_timeout = '15s';
ALTER ROLE rms_app      IN DATABASE rms SET idle_in_transaction_session_timeout = '10s';
ALTER ROLE rms_app      IN DATABASE rms SET search_path = 'rms, app, extensions, public';

ALTER ROLE rms_platform IN DATABASE rms SET statement_timeout = '30s';
ALTER ROLE rms_platform IN DATABASE rms SET idle_in_transaction_session_timeout = '15s';
ALTER ROLE rms_platform IN DATABASE rms SET search_path = 'rms, app, extensions, public';

ALTER ROLE rms_readonly IN DATABASE rms SET statement_timeout = '60s';
ALTER ROLE rms_readonly IN DATABASE rms SET default_transaction_read_only = on;
ALTER ROLE rms_readonly IN DATABASE rms SET search_path = 'rms, app, extensions, public';

ALTER ROLE rms_migrator IN DATABASE rms SET search_path = 'rms, app, extensions, public';
ALTER ROLE rms_owner    IN DATABASE rms SET search_path = 'rms, app, extensions, public';

-- -----------------------------------------------------------------------------
-- Verification
-- -----------------------------------------------------------------------------
SELECT rolname,
       rolcanlogin  AS can_login,
       rolbypassrls AS bypass_rls,
       rolsuper     AS is_superuser
  FROM pg_roles
 WHERE rolname LIKE 'rms\_%'
 ORDER BY rolname;
