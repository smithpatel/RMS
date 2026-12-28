import { Client } from 'pg';

/**
 * Test database helpers.
 *
 * Connects to the SAME database the release scripts built, as three different
 * roles, because the point of the security suite is to prove what each role can
 * and cannot do. Nothing here uses a superuser.
 */

export const TENANT_A = '11111111-1111-4111-8111-111111111111';
export const TENANT_B = '22222222-2222-4222-8222-222222222222';

export const SEED = {
  tenantA: {
    id: TENANT_A,
    adminUserId: '11111111-1111-4111-8111-1111111111a1',
    recruiterUserId: '11111111-1111-4111-8111-1111111111a2',
    panelUserId: '11111111-1111-4111-8111-1111111111a3',
    hrUserId: '11111111-1111-4111-8111-1111111111a4',
    jobId: '11111111-1111-4111-8111-1111111111d1',
    candidateId: '11111111-1111-4111-8111-11111111c001',
    secondCandidateId: '11111111-1111-4111-8111-11111111c002',
    applicationId: '11111111-1111-4111-8111-11111111e001',
    questionSetVersionId: '11111111-1111-4111-8111-1111111111f1',
  },
  tenantB: {
    id: TENANT_B,
    adminUserId: '22222222-2222-4222-8222-2222222222b1',
    recruiterUserId: '22222222-2222-4222-8222-2222222222b2',
    jobId: '22222222-2222-4222-8222-2222222222d1',
    candidateId: '22222222-2222-4222-8222-22222222c001',
    applicationId: '22222222-2222-4222-8222-22222222e001',
  },
} as const;

const HOST_PORT = process.env.POSTGRES_HOST_PORT ?? '15432';

export const CONNECTION_STRINGS = {
  app:
    process.env.TEST_DATABASE_URL ??
    `postgresql://rms_app:local_app_password@localhost:${HOST_PORT}/rms`,
  platform:
    process.env.TEST_PLATFORM_DATABASE_URL ??
    `postgresql://rms_platform:local_platform_password@localhost:${HOST_PORT}/rms`,
  readonly:
    process.env.TEST_READONLY_DATABASE_URL ??
    `postgresql://rms_readonly:local_owner_password@localhost:${HOST_PORT}/rms`,
} as const;

export type DbRole = keyof typeof CONNECTION_STRINGS;

export async function connectAs(role: DbRole): Promise<Client> {
  const client = new Client({ connectionString: CONNECTION_STRINGS[role] });
  await client.connect();
  return client;
}

/**
 * Runs a callback inside a transaction with the tenant context bound, then
 * ALWAYS rolls back - the security suite must never mutate the seed data it
 * shares with the other suites.
 */
export async function withTenant<T>(
  client: Client,
  tenantId: string,
  work: (client: Client) => Promise<T>
): Promise<T> {
  await client.query('BEGIN');
  try {
    await client.query('SELECT app.set_tenant_context($1::uuid)', [tenantId]);
    return await work(client);
  } finally {
    await client.query('ROLLBACK');
  }
}

/** Same, but without establishing any tenant context. */
export async function withoutTenant<T>(client: Client, work: (client: Client) => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  try {
    return await work(client);
  } finally {
    await client.query('ROLLBACK');
  }
}

export async function expectDatabaseError(
  promise: Promise<unknown>,
  matcher: RegExp
): Promise<void> {
  await expect(promise).rejects.toThrow(matcher);
}
