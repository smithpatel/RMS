import { resolve } from 'node:path';

import type { Config } from 'jest';

/**
 * Four projects, run separately in CI so a slow integration suite never hides a
 * fast unit regression.
 *
 *   unit         pure logic, no I/O
 *   integration  real PostgreSQL, real Prisma
 *   security     tenant isolation and authorization - real PostgreSQL only.
 *                PostgreSQL is NEVER mocked here: mocking the thing that
 *                enforces isolation would test nothing.
 *   e2e          Supertest against a booted Nest application
 *
 * rootDir is absolute because a relative project rootDir would be resolved
 * against the parent rootDir and end up one directory too high.
 */
const ROOT = resolve(__dirname, '..');

const moduleNameMapper = {
  '^@/(.*)$': '<rootDir>/src/$1',
  '^@common/(.*)$': '<rootDir>/src/common/$1',
  '^@modules/(.*)$': '<rootDir>/src/modules/$1',
  '^@config/(.*)$': '<rootDir>/src/config/$1',
  '^@test/(.*)$': '<rootDir>/test/$1',
};

const transform: Config['transform'] = {
  '^.+\\.ts$': ['ts-jest', { tsconfig: resolve(ROOT, 'tsconfig.json'), isolatedModules: true }],
};

const databaseSetup = ['<rootDir>/test/setup-database.ts'];

const config: Config = {
  rootDir: ROOT,
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      rootDir: ROOT,
      testMatch: ['<rootDir>/test/unit/**/*.spec.ts'],
      transform,
      moduleNameMapper,
    },
    {
      displayName: 'integration',
      testEnvironment: 'node',
      rootDir: ROOT,
      testMatch: ['<rootDir>/test/integration/**/*.spec.ts'],
      setupFilesAfterEnv: databaseSetup,
      transform,
      moduleNameMapper,
    },
    {
      displayName: 'security',
      testEnvironment: 'node',
      rootDir: ROOT,
      testMatch: ['<rootDir>/test/security/**/*.spec.ts'],
      setupFilesAfterEnv: databaseSetup,
      transform,
      moduleNameMapper,
    },
    {
      displayName: 'e2e',
      testEnvironment: 'node',
      rootDir: ROOT,
      testMatch: ['<rootDir>/test/e2e/**/*.spec.ts'],
      setupFilesAfterEnv: databaseSetup,
      transform,
      moduleNameMapper,
    },
  ],
  // Database-backed suites talk to a real PostgreSQL instance, so the default
  // 5s timeout is too tight for the first connection.
  testTimeout: 30_000,
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.module.ts', '!src/main.ts', '!src/**/index.ts'],
  coverageDirectory: 'coverage',
  coverageThreshold: {
    global: { branches: 60, functions: 65, lines: 70, statements: 70 },
    // The parts that decide who can see what are held to a higher bar than the
    // codebase average, which is where coverage actually buys safety.
    'src/modules/authorization/**/*.ts': { branches: 90, functions: 95, lines: 95, statements: 95 },
    'src/common/guards/**/*.ts': { branches: 85, functions: 90, lines: 90, statements: 90 },
    'src/common/database/tenant-transaction.service.ts': {
      branches: 85,
      functions: 100,
      lines: 95,
      statements: 95,
    },
  },
};

export default config;
