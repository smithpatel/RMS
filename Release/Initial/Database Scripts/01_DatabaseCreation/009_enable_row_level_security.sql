-- =============================================================================
-- 009_enable_row_level_security.sql
-- -----------------------------------------------------------------------------
-- Release      : Initial
-- Purpose      : Turn on (and FORCE) Row-Level Security for every table in the
--                `rms` schema.
-- Run as       : rms_migrator (inherits rms_owner)
-- Idempotent   : yes
--
-- Why FORCE
--   ENABLE alone exempts the table OWNER. FORCE removes that exemption, so even
--   rms_owner must satisfy a policy to read or write rows. Combined with the
--   rule that the runtime role (rms_app) never owns a table, this means there is
--   no role in the system that silently bypasses tenant isolation.
--
-- Deny by default
--   Enabling RLS without any policy denies ALL access. Tables listed here but
--   given no rms_app policy in script 010 (cognito_identity_links,
--   stripe_webhook_events, release_script_history) are therefore completely
--   invisible to the ordinary API role - which is exactly the intent.
-- =============================================================================

\set ON_ERROR_STOP on

SET search_path = rms, app, extensions, public;

DO $$
DECLARE
    v_table text;
    v_count integer := 0;
BEGIN
    FOR v_table IN
        SELECT c.relname
          FROM pg_class c
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'rms'
           AND c.relkind = 'r'
         ORDER BY c.relname
    LOOP
        EXECUTE format('ALTER TABLE rms.%I ENABLE ROW LEVEL SECURITY', v_table);
        EXECUTE format('ALTER TABLE rms.%I FORCE  ROW LEVEL SECURITY', v_table);
        v_count := v_count + 1;
    END LOOP;

    RAISE NOTICE 'Row-Level Security enabled and forced on % tables in schema rms.', v_count;
END
$$;

-- -----------------------------------------------------------------------------
-- Verification: no table in `rms` may be left without RLS
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_missing text;
BEGIN
    SELECT string_agg(c.relname, ', ' ORDER BY c.relname)
      INTO v_missing
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'rms'
       AND c.relkind = 'r'
       AND (c.relrowsecurity = false OR c.relforcerowsecurity = false);

    IF v_missing IS NOT NULL THEN
        RAISE EXCEPTION 'RLS is not enabled/forced on: %', v_missing;
    END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- The runtime role must never be able to bypass RLS
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_role text;
BEGIN
    FOR v_role IN SELECT unnest(ARRAY['rms_app', 'rms_platform', 'rms_readonly']) LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_role AND (rolbypassrls OR rolsuper)) THEN
            RAISE EXCEPTION 'Role % must not have BYPASSRLS or SUPERUSER', v_role;
        END IF;
    END LOOP;
END
$$;
