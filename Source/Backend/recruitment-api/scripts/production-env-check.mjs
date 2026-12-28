#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(__dirname, '..');
const envModule = resolve(apiRoot, 'dist/config/env.validation.js');

if (!existsSync(envModule)) {
  console.error('Production environment check requires an API build. Run: npm run build --workspace @rms/api');
  process.exit(1);
}

const { envSchema } = await import(pathToFileURL(envModule).href);
const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('PRODUCTION ENVIRONMENT CHECK FAILED');
  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const placeholders = [
  'DATABASE_URL',
  'PLATFORM_DATABASE_URL',
  'MIGRATION_DATABASE_URL',
  'SES_FROM_ADDRESS',
  'INTERVIEW_LINK_BASE_URL',
  'CORS_ALLOWED_ORIGINS',
];

const placeholderValues = placeholders.filter((key) => {
  const value = process.env[key];
  return !value || value.includes('<') || value.includes('replace-me');
});

if (placeholderValues.length > 0) {
  console.error('PRODUCTION ENVIRONMENT CHECK FAILED');
  for (const key of placeholderValues) {
    console.error(`- ${key}: placeholder or missing value`);
  }
  process.exit(1);
}

console.log('PRODUCTION ENVIRONMENT CHECK PASSED');
