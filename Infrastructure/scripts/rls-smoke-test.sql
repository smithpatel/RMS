-- =============================================================================
-- rls-smoke-test.sql
-- -----------------------------------------------------------------------------
-- Ad-hoc tenant-isolation probe, run as rms_app against the seeded development
-- database. The real suite lives in
-- Source/Backend/recruitment-api/test/security, but this gives an immediate
-- answer during schema work.
--
--   docker exec rms-postgres psql -v ON_ERROR_STOP=0 \
--     "postgresql://rms_app:local_app_password@localhost:5432/rms" \
--     -f /release/../Infrastructure/scripts/rls-smoke-test.sql
--
-- A (Acme)   11111111-1111-4111-8111-111111111111
-- B (Globex) 22222222-2222-4222-8222-222222222222
-- =============================================================================

\set tenant_a '11111111-1111-4111-8111-111111111111'
\set tenant_b '22222222-2222-4222-8222-222222222222'

\echo '--- 1. no tenant context -> must see zero rows ---'
BEGIN;
SELECT count(*) AS candidates_without_context FROM rms.candidates;
SELECT count(*) AS users_without_context      FROM rms.users;
COMMIT;

\echo '--- 2. tenant A context -> only tenant A rows ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
SELECT count(*) AS candidates_a FROM rms.candidates;
SELECT count(DISTINCT tenant_id) AS distinct_tenants_visible FROM rms.candidates;
COMMIT;

\echo '--- 3. context is transaction scoped -> gone after COMMIT (pool leak) ---'
BEGIN;
SELECT app.current_tenant_id() AS context_after_commit;
SELECT count(*) AS candidates_after_commit FROM rms.candidates;
COMMIT;

\echo '--- 4. tenant A cannot read tenant B rows by id ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
SELECT count(*) AS globex_candidate_visible_to_acme
  FROM rms.candidates WHERE id = '22222222-2222-4222-8222-22222222c001';
COMMIT;

\echo '--- 5. tenant A cannot UPDATE tenant B rows ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
UPDATE rms.candidates SET first_name = 'Hacked'
 WHERE id = '22222222-2222-4222-8222-22222222c001';
COMMIT;

\echo '--- 6. tenant A cannot DELETE tenant B rows ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
DELETE FROM rms.candidates WHERE id = '22222222-2222-4222-8222-22222222c001';
COMMIT;

\echo '--- 7. INSERT with a foreign tenant_id must violate WITH CHECK ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
INSERT INTO rms.candidates
       (tenant_id, candidate_reference_number, first_name, last_name, email, mobile_number,
        total_experience_years, relevant_experience_years)
VALUES (:'tenant_b', 'EVIL-0001', 'Mallory', 'Cross', 'mallory@example.com', '+91 90000 00001', 1, 1);
ROLLBACK;

\echo '--- 8. cross-tenant foreign key must be rejected ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
INSERT INTO rms.candidate_job_applications
       (tenant_id, candidate_id, job_requirement_id, application_reference_number)
VALUES (:'tenant_a',
        '11111111-1111-4111-8111-11111111c002',
        '22222222-2222-4222-8222-2222222222d1',   -- Globex job
        'EVIL-APP-0001');
ROLLBACK;

\echo '--- 9. tenant_id is immutable ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
UPDATE rms.candidates SET tenant_id = :'tenant_b'
 WHERE id = '11111111-1111-4111-8111-11111111c001';
ROLLBACK;

\echo '--- 10. audit log is append only for the API role ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
UPDATE rms.audit_logs SET action = 'tampered' WHERE tenant_id = :'tenant_a';
ROLLBACK;

\echo '--- 11. platform-only tables are invisible to the API role ---'
BEGIN;
SELECT count(*) FROM rms.cognito_identity_links;
ROLLBACK;

\echo '--- 12. published question set version is immutable ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
UPDATE rms.question_set_versions SET time_limit_minutes = 5
 WHERE id = '11111111-1111-4111-8111-1111111111f1';
ROLLBACK;

\echo '--- 13. soft delete succeeds for the API role (filtering is app-layer) ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
UPDATE rms.candidates SET is_deleted = TRUE WHERE id = '11111111-1111-4111-8111-11111111c002';
SELECT count(*) AS rows_in_tenant,
       count(*) FILTER (WHERE is_deleted) AS soft_deleted,
       count(*) FILTER (WHERE NOT is_deleted) AS active_rows
  FROM rms.candidates;
SELECT deleted_at IS NOT NULL AS deleted_at_set
  FROM rms.candidates WHERE id = '11111111-1111-4111-8111-11111111c002';
ROLLBACK;

\echo '--- 14. optimistic concurrency: version increments, created_at preserved ---'
BEGIN;
SELECT app.set_tenant_context(:'tenant_a');
SELECT version AS version_before FROM rms.candidates WHERE id = '11111111-1111-4111-8111-11111111c001';
UPDATE rms.candidates SET recruiter_notes = 'probe' WHERE id = '11111111-1111-4111-8111-11111111c001';
SELECT version AS version_after, updated_at IS NOT NULL AS updated_at_set
  FROM rms.candidates WHERE id = '11111111-1111-4111-8111-11111111c001';
ROLLBACK;
