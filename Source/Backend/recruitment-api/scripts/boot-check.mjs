#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Boots the compiled application, probes the health endpoints, and exits.
 *
 * Used by CI and locally to prove the dependency graph actually resolves -
 * a type-check cannot catch a missing provider or a circular module.
 */

import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const API_ROOT = resolve(__dirname, '..');
const APP_ROOT = resolve(API_ROOT, '..', '..', '..');

const envPath = resolve(APP_ROOT, '.env');
const env = { ...process.env };

if (existsSync(envPath)) {
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
}

// Workers would start polling the database during the probe; the point here is
// the DI graph, not the schedulers.
env.WORKERS_ENABLED = 'false';

const child = spawn(process.execPath, [resolve(API_ROOT, 'dist', 'main.js')], {
  cwd: API_ROOT,
  env,
  stdio: ['ignore', 'pipe', 'pipe'],
});

let output = '';
const capture = (chunk) => {
  output += chunk.toString();
};
child.stdout.on('data', capture);
child.stderr.on('data', capture);

const port = env.API_PORT ?? '3000';
const deadline = Date.now() + 45_000;

async function probe(path) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`);
  return { status: response.status, body: await response.json() };
}

async function waitForBoot() {
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Process exited early with code ${child.exitCode}.`);
    }
    try {
      const health = await probe('/api/v1/health');
      if (health.status === 200) return health;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Timed out waiting for the application to listen.');
}

/** Detaching the pipes before killing avoids a libuv assertion on Windows. */
function shutdown(code) {
  child.stdout.removeAllListeners();
  child.stderr.removeAllListeners();
  child.kill();
  setTimeout(() => process.exit(code), 100).unref();
}

try {
  const health = await waitForBoot();
  console.log('health  ', JSON.stringify(health.body));

  const ready = await probe('/api/v1/health/ready');
  console.log('readiness', JSON.stringify(ready.body));

  // Deny-by-default check: an unauthenticated call to a protected route must
  // be rejected, not served.
  const protectedRoute = await fetch(`http://127.0.0.1:${port}/api/v1/companies`);
  console.log('unauthenticated /companies ->', protectedRoute.status);

  const ok = health.status === 200 && ready.body.status === 'ok' && protectedRoute.status === 401;
  console.log(ok ? '\nBOOT CHECK PASSED' : '\nBOOT CHECK FAILED');
  shutdown(ok ? 0 : 1);
} catch (error) {
  console.error(`\nBOOT CHECK FAILED: ${error.message}\n`);
  console.error(output.slice(-4000));
  shutdown(1);
}
