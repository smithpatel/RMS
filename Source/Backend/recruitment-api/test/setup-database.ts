import { Client } from 'pg';

import { CONNECTION_STRINGS } from './support/database';

/**
 * Fails fast with an actionable message if the test database has not been
 * prepared, rather than letting every test fail with a confusing connection
 * error.
 */
beforeAll(async () => {
  // Uses the PLATFORM connection on purpose: rms_app sees no rows without a
  // tenant context, so checking the seed as rms_app would always report it
  // missing - the precondition check would be defeated by the very isolation
  // these tests exist to prove.
  const client = new Client({ connectionString: CONNECTION_STRINGS.platform });

  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      'Cannot reach the test database.\n' +
        '  Start it with:  npm run db:up\n' +
        '  Then apply:     npm run db:release -- --data --dev-seed\n' +
        `  Original error: ${(error as Error).message}`
    );
  }

  try {
    const { rows } = await client.query<{ tenants: string }>(
      "SELECT count(*)::text AS tenants FROM rms.tenants WHERE tenant_code IN ('ACME','GLOBEX')"
    );

    if (Number(rows[0]?.tenants ?? 0) < 2) {
      throw new Error(
        'The development seed is missing. Run: npm run db:release -- --data --dev-seed'
      );
    }
  } finally {
    await client.end();
  }
}, 30_000);
