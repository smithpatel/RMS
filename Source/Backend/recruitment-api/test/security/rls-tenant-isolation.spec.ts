import type { Client } from 'pg';

import { SEED, TENANT_A, TENANT_B, connectAs, withTenant, withoutTenant } from '../support/database';

/**
 * Tenant isolation, proven against a REAL PostgreSQL instance as the ordinary
 * runtime role.
 *
 * These tests deliberately bypass the NestJS application layer and talk
 * straight to the database. If they pass, tenant isolation holds even when an
 * application-layer filter is forgotten - which is the entire reason RLS exists
 * in this design. Mocking PostgreSQL here would test nothing at all.
 */
describe('RLS tenant isolation (rms_app)', () => {
  let app: Client;

  beforeAll(async () => {
    app = await connectAs('app');
  });

  afterAll(async () => {
    await app.end();
  });

  describe('without a tenant context', () => {
    it.each([
      'candidates',
      'users',
      'job_requirements',
      'candidate_job_applications',
      'interviews',
      'offer_letters',
      'audit_logs',
    ])('returns zero rows from rms.%s', async (table) => {
      await withoutTenant(app, async (client) => {
        const { rows } = await client.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM rms.${table}`
        );
        expect(Number(rows[0]!.count)).toBe(0);
      });
    });

    it('cannot insert, because WITH CHECK compares against a NULL context', async () => {
      await withoutTenant(app, async (client) => {
        await expect(
          client.query(
            `INSERT INTO rms.candidates
               (tenant_id, candidate_reference_number, first_name, last_name, email, mobile_number,
                total_experience_years, relevant_experience_years)
             VALUES ($1::uuid, 'X-1', 'No', 'Context', 'no.context@example.com', '+91 90000 00000', 1, 1)`,
            [TENANT_A]
          )
        ).rejects.toThrow(/row-level security/i);
      });
    });
  });

  describe('read isolation', () => {
    it('shows only tenant A rows when bound to tenant A', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const { rows } = await client.query<{ tenant_id: string }>(
          'SELECT DISTINCT tenant_id FROM rms.candidates'
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]!.tenant_id).toBe(TENANT_A);
      });
    });

    it('cannot see a tenant B row even when addressed by primary key', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const { rows } = await client.query(
          'SELECT id FROM rms.candidates WHERE id = $1::uuid',
          [SEED.tenantB.candidateId]
        );
        expect(rows).toHaveLength(0);
      });
    });

    it('cannot reach tenant B rows through a join', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const { rows } = await client.query(
          `SELECT c.id
             FROM rms.candidates c
             JOIN rms.candidate_job_applications a ON a.candidate_id = c.id
             JOIN rms.job_requirements j ON j.id = a.job_requirement_id
            WHERE j.id = $1::uuid`,
          [SEED.tenantB.jobId]
        );
        expect(rows).toHaveLength(0);
      });
    });

    it('cannot reach tenant B rows through a nested relation', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const { rows } = await client.query(
          `SELECT o.id
             FROM rms.question_options o
             JOIN rms.question_bank q ON q.id = o.question_id
            WHERE q.tenant_id = $1::uuid`,
          [TENANT_B]
        );
        expect(rows).toHaveLength(0);
      });
    });
  });

  describe('write isolation', () => {
    it('updates zero rows when targeting tenant B', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const result = await client.query(
          "UPDATE rms.candidates SET first_name = 'Tampered' WHERE id = $1::uuid",
          [SEED.tenantB.candidateId]
        );
        expect(result.rowCount).toBe(0);
      });
    });

    it('deletes zero rows when targeting tenant B', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const result = await client.query('DELETE FROM rms.candidates WHERE id = $1::uuid', [
          SEED.tenantB.candidateId,
        ]);
        expect(result.rowCount).toBe(0);
      });
    });

    it('rejects an insert that claims a foreign tenant_id', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(
          client.query(
            `INSERT INTO rms.candidates
               (tenant_id, candidate_reference_number, first_name, last_name, email, mobile_number,
                total_experience_years, relevant_experience_years)
             VALUES ($1::uuid, 'EVIL-1', 'Mallory', 'Cross', 'mallory@example.com', '+91 90000 00001', 1, 1)`,
            [TENANT_B]
          )
        ).rejects.toThrow(/row-level security/i);
      });
    });

    it('refuses to move a row to another tenant', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(
          client.query('UPDATE rms.candidates SET tenant_id = $1::uuid WHERE id = $2::uuid', [
            TENANT_B,
            SEED.tenantA.candidateId,
          ])
        ).rejects.toThrow(/tenant_id is immutable/i);
      });
    });
  });

  describe('cross-tenant references', () => {
    it('rejects an application that points at another tenant\'s job', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(
          client.query(
            `INSERT INTO rms.candidate_job_applications
               (tenant_id, candidate_id, job_requirement_id, application_reference_number)
             VALUES ($1::uuid, $2::uuid, $3::uuid, 'EVIL-APP-1')`,
            [TENANT_A, SEED.tenantA.secondCandidateId, SEED.tenantB.jobId]
          )
        ).rejects.toThrow(/foreign key constraint/i);
      });
    });

    it('rejects assigning another tenant\'s user to a job', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(
          client.query(
            `INSERT INTO rms.job_recruiters (tenant_id, job_requirement_id, user_id)
             VALUES ($1::uuid, $2::uuid, $3::uuid)`,
            [TENANT_A, SEED.tenantA.jobId, SEED.tenantB.recruiterUserId]
          )
        ).rejects.toThrow(/foreign key constraint/i);
      });
    });
  });

  describe('connection pool safety', () => {
    it('discards the tenant context when the transaction ends', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const { rows } = await client.query<{ count: string }>(
          'SELECT count(*)::text AS count FROM rms.candidates'
        );
        expect(Number(rows[0]!.count)).toBeGreaterThan(0);
      });

      // Same physical connection, new transaction, no context carried over.
      const { rows } = await app.query<{ tenant: string | null; count: string }>(
        'SELECT app.current_tenant_id()::text AS tenant, (SELECT count(*)::text FROM rms.candidates) AS count'
      );

      expect(rows[0]!.tenant).toBeNull();
      expect(Number(rows[0]!.count)).toBe(0);
    });

    it('does not leak tenant A context into a tenant B transaction', async () => {
      await withTenant(app, TENANT_A, async () => undefined);

      await withTenant(app, TENANT_B, async (client) => {
        const { rows } = await client.query<{ tenant_id: string }>(
          'SELECT DISTINCT tenant_id FROM rms.candidates'
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]!.tenant_id).toBe(TENANT_B);
      });
    });
  });

  describe('privilege hardening', () => {
    it('cannot read the platform-only identity table', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(client.query('SELECT 1 FROM rms.cognito_identity_links')).rejects.toThrow(
          /permission denied/i
        );
      });
    });

    it('cannot read Stripe webhook events', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(client.query('SELECT 1 FROM rms.stripe_webhook_events')).rejects.toThrow(
          /permission denied/i
        );
      });
    });

    // Separate transactions: the first failure aborts the transaction, so a
    // second statement would report "transaction is aborted" rather than its
    // own permission error.
    it('cannot UPDATE the audit trail', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(
          client.query("UPDATE rms.audit_logs SET action = 'tampered'")
        ).rejects.toThrow(/permission denied/i);
      });
    });

    it('cannot DELETE from the audit trail', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(client.query('DELETE FROM rms.audit_logs')).rejects.toThrow(
          /permission denied/i
        );
      });
    });

    it('cannot change a published question set version', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await expect(
          client.query('UPDATE rms.question_set_versions SET time_limit_minutes = 5 WHERE id = $1::uuid', [
            SEED.tenantA.questionSetVersionId,
          ])
        ).rejects.toThrow(/PUBLISHED and immutable/i);
      });
    });

    it('does not hold BYPASSRLS', async () => {
      const { rows } = await app.query<{ bypass: boolean; superuser: boolean }>(
        'SELECT rolbypassrls AS bypass, rolsuper AS superuser FROM pg_roles WHERE rolname = current_user'
      );
      expect(rows[0]!.bypass).toBe(false);
      expect(rows[0]!.superuser).toBe(false);
    });

    it('does not own any table', async () => {
      const { rows } = await app.query<{ count: string }>(
        `SELECT count(*)::text AS count
           FROM pg_class c
           JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname IN ('rms','app') AND c.relowner = current_user::regrole`
      );
      expect(Number(rows[0]!.count)).toBe(0);
    });
  });

  describe('soft delete', () => {
    it('succeeds and stamps deleted_at', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await client.query('UPDATE rms.candidates SET is_deleted = TRUE WHERE id = $1::uuid', [
          SEED.tenantA.secondCandidateId,
        ]);

        const { rows } = await client.query<{ deleted_at: Date | null }>(
          'SELECT deleted_at FROM rms.candidates WHERE id = $1::uuid',
          [SEED.tenantA.secondCandidateId]
        );
        expect(rows[0]!.deleted_at).not.toBeNull();
      });
    });

    it('keeps the soft-deleted row inside its own tenant', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        await client.query('UPDATE rms.candidates SET is_deleted = TRUE WHERE id = $1::uuid', [
          SEED.tenantA.secondCandidateId,
        ]);
      });

      await withTenant(app, TENANT_B, async (client) => {
        const { rows } = await client.query('SELECT id FROM rms.candidates WHERE id = $1::uuid', [
          SEED.tenantA.secondCandidateId,
        ]);
        expect(rows).toHaveLength(0);
      });
    });
  });

  describe('optimistic concurrency', () => {
    it('increments version and preserves created_at', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const before = await client.query<{ version: number; created_at: Date }>(
          'SELECT version, created_at FROM rms.candidates WHERE id = $1::uuid',
          [SEED.tenantA.candidateId]
        );

        await client.query("UPDATE rms.candidates SET recruiter_notes = 'probe' WHERE id = $1::uuid", [
          SEED.tenantA.candidateId,
        ]);

        const after = await client.query<{ version: number; created_at: Date; updated_at: Date | null }>(
          'SELECT version, created_at, updated_at FROM rms.candidates WHERE id = $1::uuid',
          [SEED.tenantA.candidateId]
        );

        expect(after.rows[0]!.version).toBe(before.rows[0]!.version + 1);
        expect(after.rows[0]!.created_at).toEqual(before.rows[0]!.created_at);
        expect(after.rows[0]!.updated_at).not.toBeNull();
      });
    });

    it('a stale version guard matches no rows', async () => {
      await withTenant(app, TENANT_A, async (client) => {
        const result = await client.query(
          "UPDATE rms.candidates SET recruiter_notes = 'stale' WHERE id = $1::uuid AND version = $2",
          [SEED.tenantA.candidateId, 9999]
        );
        expect(result.rowCount).toBe(0);
      });
    });
  });
});

describe('RLS tenant isolation (rms_readonly)', () => {
  let readonly: Client;

  beforeAll(async () => {
    readonly = await connectAs('readonly');
  });

  afterAll(async () => {
    await readonly.end();
  });

  it('is tenant scoped on reads', async () => {
    await withTenant(readonly, TENANT_A, async (client) => {
      const { rows } = await client.query<{ tenant_id: string }>(
        'SELECT DISTINCT tenant_id FROM rms.candidates'
      );
      expect(rows.every((row: { tenant_id: string }) => row.tenant_id === TENANT_A)).toBe(true);
    });
  });

  it('cannot write', async () => {
    await withTenant(readonly, TENANT_A, async (client) => {
      await expect(
        client.query("UPDATE rms.candidates SET first_name = 'nope' WHERE id = $1::uuid", [
          SEED.tenantA.candidateId,
        ])
      ).rejects.toThrow(/read-only|permission denied/i);
    });
  });

  it('cannot read interview access tokens', async () => {
    await withTenant(readonly, TENANT_A, async (client) => {
      await expect(client.query('SELECT 1 FROM rms.interview_access_tokens')).rejects.toThrow(
        /permission denied/i
      );
    });
  });
});
