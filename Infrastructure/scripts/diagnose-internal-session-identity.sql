-- Read-only diagnostic for GET /api/v1/internal/session.
-- Run against the PLATFORM database using an authorized read-only/DBA connection.
-- Replace the Cognito sub and user-pool ID with values decoded locally from the
-- current access token. Do not paste or store the token itself.
--
-- REQUESTED_TENANT_UUID must match the request's X-Tenant-Id header; leave empty
-- when the request has no such header. fetchSessionSummary currently sends none.
--
-- This query makes no changes. It reports every identity candidate and whether
-- the API can resolve exactly one user for the supplied request context.

WITH input AS (
    SELECT '<COGNITO_SUB>'::text AS cognito_sub,
           '<USER_POOL_ID>'::text AS user_pool_id,
           NULLIF('<REQUESTED_TENANT_UUID_OR_EMPTY>', '')::uuid AS requested_tenant_id
),
active_identities AS (
    SELECT DISTINCT ON (u.id, u.tenant_id)
           l.id AS identity_link_id,
           l.cognito_sub,
           l.user_pool_id,
           l.user_id AS linked_user_id,
           l.tenant_id AS linked_tenant_id,
           u.id AS user_id,
           u.tenant_id AS user_tenant_id,
           u.email,
           COALESCE(u.display_name, concat_ws(' ', u.first_name, u.last_name)) AS display_name,
           u.status AS user_status,
           u.is_enabled AS user_enabled,
           u.is_deleted AS user_deleted,
           m.membership_status,
           m.is_enabled AS membership_enabled,
           t.status AS tenant_status,
           t.login_enabled AS tenant_login_enabled,
           t.is_deleted AS tenant_deleted,
           ARRAY(
               SELECT r.role_code
                 FROM rms.user_roles ur
                 JOIN rms.roles r ON r.id = ur.role_id
                WHERE ur.user_id = u.id
                  AND ur.tenant_id = u.tenant_id
                  AND ur.is_deleted = FALSE
                  AND (ur.expires_at IS NULL OR ur.expires_at > now())
           ) AS active_role_codes,
           l.linked_at
      FROM input p
      JOIN rms.cognito_identity_links l
        ON l.cognito_sub = p.cognito_sub
       AND l.user_pool_id = p.user_pool_id
       AND l.is_active = TRUE
      JOIN rms.users u
        ON u.id = l.user_id
       AND u.tenant_id = l.tenant_id
      JOIN rms.tenants t
        ON t.id = u.tenant_id
      LEFT JOIN LATERAL (
          SELECT m.membership_status, m.is_enabled
            FROM rms.user_tenant_memberships m
           WHERE m.user_id = u.id
             AND m.tenant_id = u.tenant_id
             AND m.is_deleted = FALSE
           ORDER BY m.created_at DESC
           LIMIT 1
      ) m ON TRUE
     ORDER BY u.id, u.tenant_id, l.linked_at DESC
),
identity_counts AS (
    SELECT COUNT(ai.user_id) AS active_identity_count,
           COUNT(ai.user_id) FILTER (
               WHERE p.requested_tenant_id IS NULL
                  OR ai.linked_tenant_id = p.requested_tenant_id
           ) AS eligible_identity_count
      FROM input p
      LEFT JOIN active_identities ai ON TRUE
)
SELECT CASE
           WHEN ic.active_identity_count = 0
               THEN 'NO_ACTIVE_IDENTITY_LINK'
           WHEN ic.eligible_identity_count = 0
               THEN 'REQUESTED_TENANT_HAS_NO_MATCHING_LINK'
           WHEN ic.eligible_identity_count > 1
               THEN 'AMBIGUOUS: API must not select an arbitrary user'
           ELSE 'UNIQUE_COGNITO_IDENTITY'
       END AS resolution_diagnostic,
       CASE
           WHEN ic.eligible_identity_count = 1
            AND (p.requested_tenant_id IS NULL OR ai.linked_tenant_id = p.requested_tenant_id)
               THEN ai.user_id
           ELSE NULL
       END AS expected_user_id,
       CASE
           WHEN ic.eligible_identity_count = 1
            AND (p.requested_tenant_id IS NULL OR ai.linked_tenant_id = p.requested_tenant_id)
               THEN ai.user_tenant_id
           ELSE NULL
       END AS expected_tenant_id,
       CASE
           WHEN ic.eligible_identity_count = 1
            AND (p.requested_tenant_id IS NULL OR ai.linked_tenant_id = p.requested_tenant_id)
               THEN ai.display_name
           ELSE NULL
       END AS expected_display_name,
       ic.active_identity_count,
       ic.eligible_identity_count,
       p.requested_tenant_id,
       ai.identity_link_id,
       ai.user_id AS linked_user_id,
       ai.linked_tenant_id,
       ai.user_tenant_id,
       ai.email AS linked_user_email,
       ai.display_name AS linked_user_display_name,
       ai.user_status,
       ai.user_enabled,
       ai.user_deleted,
       ai.membership_status,
       ai.membership_enabled,
       ai.tenant_status,
       ai.tenant_login_enabled,
       ai.tenant_deleted,
       ai.active_role_codes,
       ai.linked_at
  FROM input p
 CROSS JOIN identity_counts ic
  LEFT JOIN active_identities ai ON TRUE
 ORDER BY ai.linked_tenant_id, ai.user_id;
