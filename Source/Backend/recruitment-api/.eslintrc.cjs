/* eslint-env node */

/**
 * Backend lint rules.
 *
 * Beyond style, three rules exist to keep security invariants from eroding:
 *   1. PlatformPrismaService may only be injected inside the platform execution
 *      path. Everywhere else must go through TenantTransactionService so RLS
 *      applies.
 *   2. process.env is off limits outside src/config - configuration must pass
 *      through the validated schema.
 *   3. Template-literal SQL concatenation of a tenant id is banned outright.
 */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: './tsconfig.json',
    tsconfigRootDir: __dirname,
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint', 'import'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:@typescript-eslint/recommended-requiring-type-checking',
    'prettier',
  ],
  env: { node: true, jest: true },
  ignorePatterns: ['dist', 'node_modules', '.eslintrc.cjs', 'coverage'],
  rules: {
    '@typescript-eslint/interface-name-prefix': 'off',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/explicit-module-boundary-types': 'off',
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-floating-promises': 'error',
    '@typescript-eslint/no-misused-promises': 'error',
    '@typescript-eslint/require-await': 'error',
    '@typescript-eslint/consistent-type-imports': ['warn', { prefer: 'type-imports', fixStyle: 'inline-type-imports' }],
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    'no-console': ['error', { allow: ['warn', 'error'] }],
    'import/order': [
      'warn',
      {
        groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
        'newlines-between': 'always',
        alphabetize: { order: 'asc', caseInsensitive: true },
      },
    ],

    'no-restricted-syntax': [
      'error',
      {
        selector:
          "TemplateLiteral > TemplateElement[value.raw=/\\b(WHERE|AND|OR)\\s+tenant_id\\s*=\\s*$/]",
        message:
          'Never concatenate a tenant id into SQL. Use a bind parameter and rely on app.set_tenant_context().',
      },
      {
        selector: "MemberExpression[object.object.name='process'][object.property.name='env']",
        message: 'Read configuration through AppConfigService, not process.env.',
      },
    ],
  },
  overrides: [
    {
      // Only these paths may use the privileged, cross-tenant connection.
      files: ['src/**/*.ts'],
      excludedFiles: [
        'src/common/database/**',
        'src/common/auth/principal.resolver.ts',
        'src/common/guards/interview-token.guard.ts',
        'src/common/events/outbox.dispatcher.ts',
        'src/modules/companies/**',
        'src/modules/tenants/**',
        'src/modules/subscriptions/stripe-webhook.service.ts',
        'src/modules/identity/**',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              {
                name: '../database/prisma.service',
                importNames: ['PlatformPrismaService'],
                message:
                  'PlatformPrismaService bypasses tenant scoping. Use TenantTransactionService.run() instead.',
              },
            ],
            patterns: [
              {
                group: ['**/common/database/prisma.service'],
                importNames: ['PlatformPrismaService'],
                message:
                  'PlatformPrismaService bypasses tenant scoping. Use TenantTransactionService.run() instead.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/config/**/*.ts', 'scripts/**/*.ts', 'test/**/*.ts'],
      rules: { 'no-restricted-syntax': 'off' },
    },
    {
      files: ['test/**/*.ts'],
      rules: {
        '@typescript-eslint/no-non-null-assertion': 'off',
        '@typescript-eslint/no-unsafe-assignment': 'off',
      },
    },
  ],
};
