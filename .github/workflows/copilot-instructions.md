# RMS Application
It is a recruitment management system designed to streamline the hiring process.

## Architecture

This is an npm-workspaces monorepo and a modular-monolith SaaS:

- `Source/Frontend/recruitment-web` is the React 18, TypeScript, Vite PWA. It handles the recruiter and candidate experiences and uses OIDC with Amazon Cognito for sign-in.
- `Source/Backend/recruitment-api` is the NestJS REST API. Domain modules own recruitment capabilities (candidates, jobs, interviews, assessments, offers, users, reporting, and related services); shared modules provide authentication, authorization, configuration, database, storage, and event infrastructure.
- `Source/Shared` holds TypeScript contracts, types, enums, permissions, and Zod validation shared by the API and web app. Keep cross-layer data shapes here rather than duplicating them. Validate API request inputs with DTOs bound through Nest pipes; define shared validation schemas in `Source/Shared` using Zod, and have DTOs reuse those schemas where a shared shape exists. Do not add new class-validator decorators to DTOs that already have a Zod schema in `Source/Shared`.
- `Release/Initial/Database Scripts` defines the PostgreSQL schemas, tables, roles, functions, and row-level-security policies. The API's Prisma schema/client supports application access; release SQL is applied through the database release scripts. When a database schema change is required, update the release SQL under `Release/Initial/Database Scripts` and the Prisma schema together in the same change. Do not apply migrations directly to a database.
- `Infrastructure` contains Terraform and operational scripts. `Deployment/docker-compose.yml` runs the local PostgreSQL, API, web, and Mailpit services.

### Request and data flow

The browser calls the versioned API. Request-context middleware establishes correlation and tenant context; global guards enforce rate limits, Cognito or interview-token identity, permissions, and subscription entitlements. Controllers validate DTOs, while domain services perform resource-level authorization and business operations.

Tenant-owned database work goes through `TenantTransactionService`, which binds the tenant inside each transaction. PostgreSQL RLS is the final tenant-isolation boundary. The application and platform database roles use separate Prisma clients; platform access is restricted to explicit cross-tenant operations such as identity resolution and Super Admin work.

Business changes, audit records, queued notifications, and outbox events are written transactionally. Background workers dispatch committed events and notifications after commit. File metadata is managed by the API, whileclients transfer file contents directly through short-lived presigned storage URLs; local and S3 storage are adapters behind a shared port.

Keep domain modules loosely coupled: publish durable side effects through the outbox rather than calling external services inline, and preserve the separate candidate and reviewer data projections for interview flows.

### Namespace and module pattern

Organize API code by domain under `src/modules/<domain>/`; keep domain controllers, services, DTOs, and NestJS modules together. Put reusable infrastructure in `src/common/`, configuration in `src/config/`, and cross-application types/contracts in `Source/Shared`. Use resource-oriented controller paths below the configured global prefix and URI version (currently `/api/v1`, for example `@Controller('jobs')`). Database objects belong to the `rms` schema; tenant-context helper functions belong to `app`. Follow these boundaries rather than introducing TypeScript `namespace` declarations or cross-domain catch-all modules.

### Controller pattern

Controllers are thin HTTP adapters: declare a resource base path, document endpoints with the existing Swagger decorators, bind and validate inputs with DTOs and Nest pipes, declare required permissions/features with authorization decorators, and delegate work to the domain service. Use UUID parsing for UUID path parameters and explicit HTTP status codes where the default is not appropriate. Keep business rules, resource-level authorization, transactions, and persistence in services.

### Error handling

Use the application exception types from `common/errors` for expected validation, authorization, not-found, conflict, and concurrency failures. The global exception filter converts errors to the shared API error envelope with a stable code and correlation ID. Do not return ad-hoc error bodies, expose SQL/Prisma details or stack traces, or catch and suppress failures; unexpected errors should reach the global filter and be logged there. Return not-found semantics when revealing resource existence would expose another tenant's data.

### Database access

Access tenant-owned rows only through `TenantTransactionService.run()`, using its transaction-scoped client for the complete unit of work. Use `runForTenant()` in background work that has no request context. Keep related mutations, audit entries, notifications, and outbox events in the same transaction. Use `runAsPlatform()` only for explicitly authorized cross-tenant operations (identity resolution and Super Admin work); for any other platform-level work, use a tenant-scoped transaction through `TenantTransactionService.run()` or `runForTenant()`. Use parameterized Prisma queries and preserve PostgreSQL RLS as a required isolation layer, not a substitute for service authorization.

### Authentication

Authentication is global and deny-by-default. Protected routes use bearer JWTs verified against Cognito; principal resolution validates tenant membership, and `X-Tenant-Id` is only a membership-checked tenant hint. Candidate interview routes use the separate opaque interview-token flow and guard, not Cognito identity. Mark unauthenticated routes explicitly with `@Public()` and candidate interview routes with `@InterviewTokenAuth()` (from `common/decorators/authorization.decorators.ts`); never weaken or bypass the global guards. Authorization remains layered: permission/entitlement guards check action-level access, while services enforce resource-level access.

## Copilot Agent Behavior

- Inspect the relevant domain module, shared contracts, and nearby tests before changing behavior; follow established local patterns.
- Do not run UI test cases.
- Keep controllers thin, domain logic in services, and shared API shapes in `Source/Shared`. When behavior changes, update the unit tests in the same domain module, any integration or e2e tests that exercise the changed endpoint or service, and the Swagger decorators on changed controllers. Do not edit documentation outside the changed module unless the change alters a documented public API.
- Preserve tenant isolation, authorization checks, candidate/reviewer data boundaries, and sensitive-data protections. Do not use privileged database access as a shortcut.
- Prefer focused changes. Run the tests in the changed domain module and its directly related test files, plus the TypeScript type check for the affected workspace. Run the full workspace test suite only when shared contracts in `Source/Shared` change. Do not swallow errors, leak secrets or internal database details, or claim validation passed unless it was run.