-- =============================================================================
-- 002_create_extensions.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Install the PostgreSQL extensions the schema depends on.
-- Run as       : rms_migrator (which inherits rms_owner) with rds_superuser,
--                or a cluster superuser on a local/dev instance.
-- Connect to   : the `rms` database
-- Idempotent   : yes
--
-- Extensions are deliberately installed into a dedicated `extensions` schema so
-- that application code must qualify or rely on an explicit search_path, and so
-- that an attacker who can create objects in `public` cannot shadow them.
-- =============================================================================

\set ON_ERROR_STOP on

CREATE SCHEMA IF NOT EXISTS extensions AUTHORIZATION rms_owner;

-- gen_random_uuid(), digest(), hmac() - UUID primary keys and token hashing.
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- Trigram indexes powering safe ILIKE search on candidate / job text columns.
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Composite / GiST exclusion-constraint support used by scheduling indexes.
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

-- Accent-insensitive normalisation for candidate name search.
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

-- Query performance telemetry. Available on RDS once added to
-- shared_preload_libraries by the parameter group.
DO $$
BEGIN
    BEGIN
        CREATE EXTENSION IF NOT EXISTS pg_stat_statements WITH SCHEMA extensions;
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'pg_stat_statements not available on this instance - skipping (%).', SQLERRM;
    END;
END
$$;

GRANT USAGE ON SCHEMA extensions TO rms_app, rms_platform, rms_readonly, rms_migrator;

-- Make extension functions resolvable for every role without polluting public.
ALTER DATABASE rms SET search_path = 'rms, app, extensions, public';

-- -----------------------------------------------------------------------------
-- Verification
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_missing text;
BEGIN
    SELECT string_agg(e, ', ')
      INTO v_missing
      FROM unnest(ARRAY['pgcrypto', 'pg_trgm', 'btree_gist', 'unaccent']) AS e
     WHERE NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = e);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'Required extensions missing: %', v_missing;
    END IF;
END
$$;
