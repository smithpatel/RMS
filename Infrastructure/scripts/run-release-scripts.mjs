#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * =============================================================================
 * run-release-scripts.mjs
 * -----------------------------------------------------------------------------
 * Applies the hand-written release SQL scripts in order and records a SHA-256
 * checksum for each one in rms.release_script_history.
 *
 * This checksum ledger is what stops the manually reviewed release scripts and
 * the Prisma migration history from silently diverging:
 *
 *   * A script that has already been applied is skipped.
 *   * A script whose content changed after it was applied is a hard error -
 *     the fix is a NEW script in a NEW release folder, never an edit in place.
 *   * `npm run db:drift` then asserts that `prisma migrate diff` reports no
 *     difference between the live schema and prisma/schema.prisma.
 *
 * Usage
 *   node Infrastructure/scripts/run-release-scripts.mjs [options]
 *
 *   --release <name>   Release folder under Application/Release (default: Initial)
 *   --data             Also run 02_DataScripts (master data)
 *   --dev-seed         Pass -v dev_seed=yes so 008_seed_development_data runs
 *   --only <file>      Run a single script by file name
 *   --runner <mode>    auto | psql | docker      (default: auto)
 *   --force            Re-run scripts whose checksum changed (LOCAL ONLY)
 *   --dry-run          List what would run and exit
 *
 * Execution roles
 *   01_DatabaseCreation -> rms_migrator  (owns DDL, inherits rms_owner)
 *   02_DataScripts      -> rms_platform  (holds the permissive RLS policies)
 * =============================================================================
 */

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(__dirname, '..', '..');

// -----------------------------------------------------------------------------
// Arguments
// -----------------------------------------------------------------------------
function parseArgs(argv) {
  const args = {
    release: 'Initial',
    data: false,
    devSeed: false,
    only: null,
    runner: 'auto',
    force: false,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    switch (token) {
      case '--release':
        args.release = argv[++i];
        break;
      case '--data':
        args.data = true;
        break;
      case '--dev-seed':
        args.data = true;
        args.devSeed = true;
        break;
      case '--only':
        args.only = argv[++i];
        break;
      case '--runner':
        args.runner = argv[++i];
        break;
      case '--force':
        args.force = true;
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      default:
        if (token.startsWith('--')) {
          throw new Error(`Unknown option: ${token}`);
        }
    }
  }

  return args;
}

const args = parseArgs(process.argv.slice(2));

// -----------------------------------------------------------------------------
// Environment
// -----------------------------------------------------------------------------
function loadDotEnv() {
  const envPath = join(APP_ROOT, '.env');
  if (!existsSync(envPath)) return;

  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    if (process.env[key] !== undefined) continue;
    process.env[key] = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
}

loadDotEnv();

const MIGRATION_URL =
  process.env.MIGRATION_DATABASE_URL ??
  'postgresql://rms_migrator:local_migrator_password@localhost:5432/rms?schema=rms';
const PLATFORM_URL =
  process.env.PLATFORM_DATABASE_URL ??
  'postgresql://rms_platform:local_platform_password@localhost:5432/rms?schema=rms';
const LEDGER_URL = process.env.RELEASE_LEDGER_DATABASE_URL ?? MIGRATION_URL;

const COMPOSE_FILE = join(APP_ROOT, 'Deployment', 'docker-compose.yml');
const POSTGRES_SERVICE = 'postgres';

// -----------------------------------------------------------------------------
// Runner selection
// -----------------------------------------------------------------------------
function hasLocalPsql() {
  const command = process.platform === 'win32' ? 'psql.exe' : 'psql';
  const probe = spawnSync(command, ['--version'], { stdio: 'ignore' });
  return probe.status === 0;
}

const runner =
  args.runner === 'auto' ? (hasLocalPsql() ? 'psql' : 'docker') : args.runner;

if (!['psql', 'docker'].includes(runner)) {
  throw new Error(`Invalid --runner value: ${runner}`);
}

// -----------------------------------------------------------------------------
// Script discovery
// -----------------------------------------------------------------------------
const RELEASE_DIR = join(APP_ROOT, 'Release', args.release, 'Database Scripts');

/** Container path for the same folder (see the /release mount in docker-compose). */
const CONTAINER_RELEASE_DIR = `/release/${args.release}/Database Scripts`;

const FOLDERS = [
  { name: '01_DatabaseCreation', url: MIGRATION_URL, role: 'rms_migrator' },
  { name: '02_DataScripts', url: PLATFORM_URL, role: 'rms_platform' },
];

function discover() {
  const planned = [];

  for (const folder of FOLDERS) {
    if (folder.name === '02_DataScripts' && !args.data) continue;

    const folderPath = join(RELEASE_DIR, folder.name);
    if (!existsSync(folderPath)) continue;

    const files = readdirSync(folderPath)
      .filter((f) => f.endsWith('.sql'))
      .sort((a, b) => a.localeCompare(b, 'en'));

    for (const file of files) {
      // 001_create_database.sql is a cluster-level script: it creates the
      // database itself and therefore cannot be applied by connecting to it.
      // Local development runs it from the postgres initdb hook; deployed
      // environments run it once by hand against the maintenance database.
      if (folder.name === '01_DatabaseCreation' && file.startsWith('001_')) continue;

      if (args.only && file !== args.only) continue;

      const developmentOnly =
        args.release === 'Initial' &&
        (file === '008_seed_development_data.sql' || file === '010_insert_acme_project_engineer_role.sql');
      if (developmentOnly && !args.devSeed) {
        console.log(`  skip   ${file}  (requires --dev-seed)`);
        continue;
      }

      const absolute = join(folderPath, file);
      planned.push({
        folder: folder.name,
        file,
        absolute,
        containerPath: `${CONTAINER_RELEASE_DIR}/${folder.name}/${file}`,
        url: folder.url,
        role: folder.role,
        checksum: createHash('sha256').update(readFileSync(absolute)).digest('hex'),
      });
    }
  }

  return planned;
}

// -----------------------------------------------------------------------------
// Execution
// -----------------------------------------------------------------------------
function runScript(script) {
  const psqlArgs = ['-v', 'ON_ERROR_STOP=1', '--no-psqlrc', '--quiet'];

  if (args.devSeed) {
    psqlArgs.push('-v', 'dev_seed=yes');
  }

  let command;
  let commandArgs;

  if (runner === 'psql') {
    command = process.platform === 'win32' ? 'psql.exe' : 'psql';
    commandArgs = [...psqlArgs, '-d', script.url.split('?')[0], '-f', script.absolute];
  } else {
    command = process.platform === 'win32' ? 'docker.exe' : 'docker';
    commandArgs = [
      'compose',
      '-f',
      COMPOSE_FILE,
      'exec',
      '-T',
      POSTGRES_SERVICE,
      'psql',
      // Inside the container the host is the service itself.
      script.url.replace(/@localhost:\d+\//, `@${POSTGRES_SERVICE}:5432/`),
      ...psqlArgs,
      '-f',
      script.containerPath,
    ];
  }

  const started = Date.now();
  const result = spawnSync(command, commandArgs, {
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    throw new Error(`${script.file} failed (exit code ${result.status}).`);
  }

  return Date.now() - started;
}

// -----------------------------------------------------------------------------
// Checksum ledger
// -----------------------------------------------------------------------------
async function withLedger(fn) {
  const client = new pg.Client({ connectionString: LEDGER_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function readHistory(client) {
  const ledgerExists = await client.query(
    `SELECT to_regclass('rms.release_script_history') IS NOT NULL AS present`
  );

  if (!ledgerExists.rows[0].present) {
    return new Map();
  }

  const { rows } = await client.query(
    `SELECT script_folder, script_name, checksum_sha256
       FROM rms.release_script_history
      WHERE release_name = $1`,
    [args.release]
  );

  return new Map(rows.map((r) => [`${r.script_folder}/${r.script_name}`, r.checksum_sha256]));
}

async function recordApplied(client, script, durationMs) {
  await client.query(
    `INSERT INTO rms.release_script_history
            (release_name, script_folder, script_name, checksum_sha256, duration_ms)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (release_name, script_folder, script_name)
     DO UPDATE SET checksum_sha256 = EXCLUDED.checksum_sha256,
                   applied_at      = now(),
                   applied_by      = current_user,
                   duration_ms     = EXCLUDED.duration_ms`,
    [args.release, script.folder, script.file, script.checksum, durationMs]
  );
}

// -----------------------------------------------------------------------------
// Main
// -----------------------------------------------------------------------------
async function main() {
  console.log(`\nRMS release runner`);
  console.log(`  release : ${args.release}`);
  console.log(`  runner  : ${runner}`);
  console.log(`  data    : ${args.data ? 'yes' : 'no'}${args.devSeed ? ' (+ dev seed)' : ''}\n`);

  const planned = discover();

  if (planned.length === 0) {
    console.log('Nothing to do.');
    return;
  }

  if (args.dryRun) {
    planned.forEach((s) => console.log(`  would run  ${s.folder}/${s.file}`));
    return;
  }

  await withLedger(async (client) => {
    const history = await readHistory(client);
    const pendingRecords = [];

    for (const script of planned) {
      const key = `${script.folder}/${script.file}`;
      const applied = history.get(key);

      if (applied && applied === script.checksum && !args.force) {
        // Verification and seed scripts are deliberately re-runnable.
        const alwaysRun =
          script.file.startsWith('012_') || script.folder === '02_DataScripts';
        if (!alwaysRun) {
          console.log(`  skip     ${key}  (already applied)`);
          continue;
        }
      }

      if (applied && applied !== script.checksum && !args.force) {
        throw new Error(
          `${key} has changed since it was applied.\n` +
            `  applied checksum : ${applied}\n` +
            `  current checksum : ${script.checksum}\n` +
            `Release scripts are immutable once applied. Add a new script in a new release folder instead.\n` +
            `Use --force only on a disposable local database.`
        );
      }

      console.log(`  run      ${key}  [${script.role}]`);
      const durationMs = runScript(script);
      pendingRecords.push({ script, durationMs });
      const { rows } = await client.query(
        `SELECT to_regclass('rms.release_script_history') IS NOT NULL AS present`
      );
      if (rows[0].present) {
        for (const pending of pendingRecords) {
          await recordApplied(client, pending.script, pending.durationMs);
        }
        pendingRecords.length = 0;
      }
      console.log(`  done     ${key}  (${durationMs} ms)\n`);
    }

    if (pendingRecords.length > 0) {
      throw new Error('Release ledger does not exist; applied scripts could not be recorded.');
    }
  });

  console.log('Release scripts applied successfully.\n');
}

main().catch((error) => {
  console.error(`\n[run-release-scripts] ${error.message}\n`);
  process.exit(1);
});
