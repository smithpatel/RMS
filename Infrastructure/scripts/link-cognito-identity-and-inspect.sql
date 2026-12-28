-- One-time link for a Cognito user created outside the RMS invitation flow.
-- Run the whole script in one session using PLATFORM_DATABASE_URL (or an
-- authorized DBA connection). Do not use the tenant-scoped API database role.
--
-- Confirm the Cognito user's sub, username, user-pool ID, and verified email
-- in Cognito. Confirm the RMS user and target tenant in User Management.
-- This script never changes rms.users.tenant_id or assigns roles.
--
-- First run is preview-only. Review the final result, then set both
-- cognito_email_verified and apply_link to TRUE and rerun to insert the link.

BEGIN;

CREATE TEMP TABLE cognito_link_config ON COMMIT DROP AS
SELECT '<COGNITO_SUB>'::text AS cognito_sub,
       '<COGNITO_USERNAME>'::text AS cognito_username,
       '<USER_POOL_ID>'::text AS user_pool_id,
       lower(btrim('<RMS_USER_EMAIL>'))::text AS email,
       '<TARGET_TENANT_UUID>'::uuid AS tenant_id,
       FALSE::boolean AS cognito_email_verified,
       FALSE::boolean AS apply_link;

DO $link$
DECLARE
    cfg record;
    rms_user record;
    membership record;
    tenant record;
    matching_users integer;
BEGIN
    SELECT * INTO STRICT cfg FROM cognito_link_config;

    IF cfg.cognito_sub = '<COGNITO_SUB>'
       OR cfg.cognito_username = '<COGNITO_USERNAME>'
       OR cfg.user_pool_id = '<USER_POOL_ID>'
       OR cfg.email = lower(btrim('<RMS_USER_EMAIL>')) THEN
        RAISE EXCEPTION 'Replace every placeholder in cognito_link_config before running this script.';
    END IF;

    SELECT count(*)
      INTO matching_users
      FROM rms.users u
     WHERE u.tenant_id = cfg.tenant_id
       AND u.email_normalized = cfg.email
       AND u.user_type = 'EMPLOYEE'
       AND u.is_deleted = FALSE;

    IF matching_users <> 1 THEN
        RAISE EXCEPTION 'Expected exactly one non-deleted employee for this email and tenant; found %.', matching_users;
    END IF;

    SELECT u.id, u.tenant_id, u.email, u.status, u.is_enabled, u.user_type
      INTO STRICT rms_user
      FROM rms.users u
     WHERE u.tenant_id = cfg.tenant_id
       AND u.email_normalized = cfg.email
       AND u.user_type = 'EMPLOYEE'
       AND u.is_deleted = FALSE;

    SELECT m.membership_status, m.is_enabled
      INTO membership
      FROM rms.user_tenant_memberships m
     WHERE m.user_id = rms_user.id
       AND m.tenant_id = rms_user.tenant_id
       AND m.is_deleted = FALSE
     ORDER BY m.created_at DESC
     LIMIT 1;

    IF NOT FOUND OR membership.membership_status <> 'ACTIVE' OR membership.is_enabled IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'The RMS user does not have an active, enabled tenant membership.';
    END IF;

    SELECT t.status, t.login_enabled, t.is_deleted
      INTO STRICT tenant
      FROM rms.tenants t
     WHERE t.id = rms_user.tenant_id;

    IF tenant.status <> 'ACTIVE' OR tenant.login_enabled IS DISTINCT FROM TRUE OR tenant.is_deleted THEN
        RAISE EXCEPTION 'The target tenant is inactive, deleted, or has login disabled.';
    END IF;

    IF NOT rms_user.is_enabled OR rms_user.status IN ('DISABLED', 'ARCHIVED', 'LOCKED') THEN
        RAISE EXCEPTION 'The RMS user is disabled, archived, or locked.';
    END IF;

    IF lower(btrim(rms_user.email)) <> cfg.email THEN
        RAISE EXCEPTION 'The Cognito email input does not match the RMS user email.';
    END IF;

    IF cfg.apply_link AND cfg.cognito_email_verified IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Verify the Cognito email in AWS and set cognito_email_verified to TRUE before linking.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM rms.cognito_identity_links l
         WHERE l.user_pool_id = cfg.user_pool_id
           AND l.cognito_sub = cfg.cognito_sub
           AND l.is_active = TRUE
           AND (l.user_id <> rms_user.id OR l.tenant_id <> rms_user.tenant_id)
    ) THEN
        RAISE EXCEPTION 'This Cognito sub is already linked to a different RMS user or tenant.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM rms.cognito_identity_links l
         WHERE l.user_pool_id = cfg.user_pool_id
           AND l.user_id = rms_user.id
           AND l.tenant_id = rms_user.tenant_id
           AND l.is_active = TRUE
           AND l.cognito_sub <> cfg.cognito_sub
    ) THEN
        RAISE EXCEPTION 'This RMS user is already linked to a different active Cognito sub.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM rms.cognito_identity_links l
         WHERE l.user_pool_id = cfg.user_pool_id
           AND l.cognito_sub = cfg.cognito_sub
           AND l.user_id = rms_user.id
           AND l.tenant_id = rms_user.tenant_id
           AND l.is_active = FALSE
    ) THEN
        RAISE EXCEPTION 'An inactive link already exists; review it before relinking.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM rms.cognito_identity_links l
         WHERE l.user_pool_id = cfg.user_pool_id
           AND l.cognito_sub = cfg.cognito_sub
           AND l.user_id = rms_user.id
           AND l.tenant_id = rms_user.tenant_id
           AND l.is_active = TRUE
    ) THEN
        RAISE NOTICE 'This Cognito identity is already linked to the requested RMS user.';
        RETURN;
    END IF;

    IF NOT cfg.apply_link THEN
        RAISE NOTICE 'Preview only: no identity link was inserted. Review the result, then set apply_link and cognito_email_verified to TRUE.';
        RETURN;
    END IF;

    INSERT INTO rms.cognito_identity_links
           (cognito_sub, cognito_username, user_pool_id, user_id, tenant_id,
            email_at_link_time, is_active)
    VALUES (cfg.cognito_sub, cfg.cognito_username, cfg.user_pool_id,
            rms_user.id, rms_user.tenant_id, rms_user.email, TRUE);
END
$link$;

SELECT cfg.cognito_sub,
       cfg.user_pool_id,
       u.id AS user_id,
       u.tenant_id,
       u.email,
       u.status AS user_status,
       m.membership_status,
       COALESCE((
           SELECT array_agg(r.role_code ORDER BY r.role_code)
             FROM rms.user_roles ur
             JOIN rms.roles r ON r.id = ur.role_id
            WHERE ur.user_id = u.id
              AND ur.tenant_id = u.tenant_id
              AND ur.is_deleted = FALSE
              AND (ur.expires_at IS NULL OR ur.expires_at > now())
       ), ARRAY[]::text[]) AS active_role_codes,
       company.id AS company_id,
       company.display_name AS company_name,
       company.logo_file_asset_id,
       COALESCE(link.is_active, FALSE) AS identity_link_active
  FROM cognito_link_config cfg
  LEFT JOIN rms.users u
    ON u.tenant_id = cfg.tenant_id
   AND u.email_normalized = cfg.email
   AND u.user_type = 'EMPLOYEE'
   AND u.is_deleted = FALSE
  LEFT JOIN LATERAL (
       SELECT m.membership_status
         FROM rms.user_tenant_memberships m
        WHERE m.user_id = u.id
          AND m.tenant_id = u.tenant_id
          AND m.is_deleted = FALSE
        ORDER BY m.created_at DESC
        LIMIT 1
  ) m ON TRUE
  LEFT JOIN LATERAL (
       SELECT c.id, c.display_name, c.logo_file_asset_id
         FROM rms.companies c
        WHERE c.tenant_id = u.tenant_id
          AND c.is_deleted = FALSE
        ORDER BY c.created_at DESC
        LIMIT 1
  ) company ON TRUE
  LEFT JOIN rms.cognito_identity_links link
    ON link.user_pool_id = cfg.user_pool_id
   AND link.cognito_sub = cfg.cognito_sub
   AND link.user_id = u.id
   AND link.tenant_id = u.tenant_id
 ORDER BY link.is_active DESC NULLS LAST;

COMMIT;
