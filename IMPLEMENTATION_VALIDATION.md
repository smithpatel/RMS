# RMS Implementation Validation Guide

This document is a practical validation checklist for the current Recruitment Management System implementation.

## 1. Prerequisites

- Windows or Linux development environment
- Node.js 20 or newer
- npm 10 or newer
- Docker Desktop
- PostgreSQL client tools (`psql`) for release-script validation
- Terraform CLI for infrastructure validation

From the repository root:

```powershell
npm install --no-audit --no-fund
Copy-Item .env.example .env
```

For local Prisma engine downloads on the Windows development machine, use the configured Windows CA bundle when required:

```powershell
$env:NODE_EXTRA_CA_CERTS = "$env:USERPROFILE\.certs\windows-ca-bundle.pem"
```

## 2. Database and RLS

Start PostgreSQL:

```powershell
npm run db:up
```

Apply the database release scripts and development data:

```powershell
npm run db:release -- --data --dev-seed
npm run db:verify
npm run prisma:generate
```

Expected results:

- PostgreSQL is available on the configured local port, normally `15432`.
- Schema verification reports all application tables and RLS policies.
- Prisma client generation completes successfully.

Run the tenant-isolation suite:

```powershell
npm run test:security --workspace @rms/api -- --runInBand
```

Expected result: `34` security tests pass.

## 3. Backend compilation and runtime

Type-check and build the API:

```powershell
npm run typecheck --workspace @rms/api
npm run build --workspace @rms/api
```

Run the boot probe:

```powershell
node Source/Backend/recruitment-api/scripts/boot-check.mjs
```

Expected output includes:

```text
health    {"status":"ok", ...}
readiness {"status":"ok", ...}
unauthenticated /companies -> 401
BOOT CHECK PASSED
```

The boot probe validates:

- Nest dependency injection startup
- Health endpoint availability
- Database readiness
- Deny-by-default access to a protected route

## 4. Backend unit tests

```powershell
npm run test:unit --workspace @rms/api -- --runInBand
```

The current unit coverage validates:

- Permission-code uniqueness
- Sensitive permission classification
- Assignment-scoped permission classification
- Candidate/reviewer contract separation

## 5. Domain implementation checklist

### Tenant and security foundation

Relevant areas:

- `Release/Initial/Database Scripts/01_DatabaseCreation`
- `Source/Backend/recruitment-api/src/common/database`
- `Source/Backend/recruitment-api/src/common/guards`
- `Source/Backend/recruitment-api/src/common/tenant`
- `Source/Backend/recruitment-api/src/modules/authorization`

Validate that every tenant transaction establishes tenant context and that cross-tenant reads and writes are rejected.

### Companies, users, jobs, and candidates

Relevant modules:

- `Source/Backend/recruitment-api/src/modules/companies`
- `Source/Backend/recruitment-api/src/modules/users`
- `Source/Backend/recruitment-api/src/modules/jobs`
- `Source/Backend/recruitment-api/src/modules/candidates`

Manual checks:

- Protected routes return `401` without authentication.
- Permission failures return `403`.
- Inaccessible resources return `404` rather than leaking existence.
- Salary fields are omitted when the caller lacks job-level salary access.
- Soft-deleted records are not returned by normal service queries.

### Questions, interviews, and evaluations

Relevant modules:

- `Source/Backend/recruitment-api/src/modules/assessment`
- `Source/Backend/recruitment-api/src/modules/interviews`
- `Source/Shared/contracts/assessment.ts`

Manual checks:

- Only published question-set versions can be invited.
- Interview tokens are opaque and only token hashes are persisted.
- Candidate responses never include correct options, model answers, reviewer explanations, or scores.
- Interview answers are validated against immutable question snapshots.
- Duplicate evaluator submissions are rejected.
- Hiring decisions preserve prior decisions and mark only the newest decision as current.

### Offers, files, and reporting

Relevant modules:

- `Source/Backend/recruitment-api/src/modules/offers`
- `Source/Backend/recruitment-api/src/modules/files`
- `Source/Backend/recruitment-api/src/modules/reporting`

Manual checks:

- An application cannot have multiple active offers.
- Offer status transitions reject invalid state changes.
- File uploads use presigned storage URLs.
- File completion verifies the object exists before marking it complete.
- Reporting aggregates are tenant scoped and require `report.view`.

## 6. Frontend PWA

Build the PWA:

```powershell
npm run build --workspace @rms/web
```

Run frontend tests:

```powershell
npm run test --workspace @rms/web
```

Start the development server:

```powershell
npm run dev:web
```

Open `http://localhost:5173` and validate:

- The overview dashboard renders.
- Sidebar navigation updates the active view.
- Role search filters the role list.
- Layout remains usable at desktop and mobile widths.
- The generated build contains `manifest.webmanifest` and `sw.js`.

Relevant frontend files:

- `Source/Frontend/recruitment-web/src/App.tsx`
- `Source/Frontend/recruitment-web/src/styles.css`
- `Source/Frontend/recruitment-web/src/App.test.tsx`
- `Source/Frontend/recruitment-web/vite.config.ts`

## 7. Design screen validation

Use a desktop viewport around `1440 x 900` and a mobile viewport around `390 x 844`. Validate both light/dark operating-system preferences, keyboard navigation, zoom at `200%`, and a slow network profile.

### Recruiter overview

Screen purpose: give a recruiter an immediate view of workload and pipeline movement.

- Left navigation remains stable while the content area changes.
- Brand, tenant switcher, active navigation state, profile control, and notification control are visible in the shell.
- The heading area contains the current date, a concise status message, and one primary create-role action.
- Metrics are scannable as four equal cards: open roles, active candidates, interviews this week, and time to hire.
- The hiring-pipeline panel contains a search field, role rows, candidate counts, stage badges, and a clear row affordance.
- The activity panel shows avatar, event, related role, and relative time without relying on color alone.
- The candidate follow-up banner appears after the main panels and does not cover or overlap content.

### Open roles

Expected screen composition:

- Page heading with `Create a role` as the primary action.
- Filter/search toolbar above a dense role table or list.
- Each row shows title, department, work mode, hiring owner, candidate count, stage, and last activity.
- Empty state explains the next action and keeps the create action available.
- Loading state preserves table dimensions with skeleton rows; error state offers retry without losing filters.

### Role detail and candidate pipeline

- Role summary appears above the pipeline, including status, location, owner, and hiring progress.
- Pipeline stages are ordered consistently from screening through offer and hiring.
- Candidate cards or rows show candidate name, current stage, latest activity, interview status, and an explicit next action.
- Salary and compensation are absent, not blanked out, when the viewer lacks salary permission.
- Candidate detail uses tabs or clear sections for profile, applications, interviews, files, evaluations, and audit activity.
- Destructive actions such as reject, delete, revoke, or withdraw require a confirmation surface with the affected record named.

### Question authoring

- Question editor separates prompt, type, difficulty, rating, scoring, options, answer key, and reviewer guidance.
- Correct options, model answers, and reviewer explanations are visually grouped as reviewer-only information.
- Draft, immutable, and published versions have visibly different status treatments.
- The publish action is unavailable for incomplete versions and requires a deliberate confirmation.
- The preview uses candidate-safe rendering and must never show the answer key.

### Interview invitation and candidate session

- Invitation form identifies the candidate, application, job, published question-set version, expiry, time limit, and resume policy.
- After creation, the raw interview URL is shown once with an explicit copy action; it is never displayed again from a normal detail view.
- Candidate session shows job title, company, progress count, server deadline, autosave state, and one question at a time when navigation requires it.
- Candidate controls are stable in size so long labels, validation messages, or selected options do not shift the layout.
- Submit requires confirmation and clearly distinguishes saved answers from unanswered questions.
- Candidate views never display scores, correct options, model answers, reviewer fields, or evaluation comments.

### Reviewer evaluation

- Reviewer screen shows the submitted answer beside the question snapshot and reviewer-only guidance.
- Question scoring supports correctness, rating, awarded score, and comments without exposing editable candidate data.
- Evaluation summary keeps technical, communication, problem-solving, cultural-fit, overall rating, recommendation, and narrative feedback grouped together.
- Submitted evaluations become read-only, while hiring-decision history remains chronological and shows the current decision distinctly.

### Offers and files

- Offer detail keeps status, candidate/job identity, dates, compensation, and approval history distinct.
- Status actions show only valid next transitions and explain why an unavailable transition cannot be used.
- File upload displays allowed type/size, progress, scan state, completion state, and retry behavior.
- Download actions are unavailable for incomplete, quarantined, or unauthorized files.

### Reports

- Dashboard summary cards show candidate count, open jobs, and active interviews.
- Pipeline, interview, and offer charts include labels or accessible data tables, not color-only meaning.
- Date range and tenant context are visible near report results.
- Empty, loading, permission-denied, and stale-data states are all designed explicitly.

### Responsive and accessibility checks

- At mobile widths, the sidebar collapses without hiding the current location or primary action.
- Tables become stacked rows or horizontal scroll regions; content must not be clipped.
- Every icon-only button has an accessible name and a visible focus state.
- Form errors appear next to the relevant field and are announced through the validation structure.
- Color contrast meets WCAG AA for text, controls, badges, and focus indicators.
- Keyboard order follows the visual reading order; dialogs trap focus and return focus to the triggering control.
- Reduced-motion preferences disable staggered reveals and nonessential transitions.

## 8. Full local validation

Run the complete local validation sequence:

```powershell
npm run test:unit --workspace @rms/api -- --runInBand
npm run test:security --workspace @rms/api -- --runInBand
npm run test --workspace @rms/web
npm run build
node Source/Backend/recruitment-api/scripts/boot-check.mjs
```

Expected result:

- API unit tests pass.
- All 34 PostgreSQL security tests pass.
- Frontend tests pass.
- Shared package, API, and PWA builds pass.
- Boot check passes.

## 9. CI validation

The GitHub Actions workflow is located at:

- `.github/workflows/ci.yml`

It runs:

- Shared package build
- API type-check and production build
- Frontend production build
- API unit tests
- PostgreSQL-backed security tests

Validate the workflow with a pull request or push to `main`.

## 10. Terraform validation

The Terraform baseline is located at:

- `Infrastructure/terraform/versions.tf`
- `Infrastructure/terraform/variables.tf`
- `Infrastructure/terraform/main.tf`
- `Infrastructure/terraform/outputs.tf`

Run:

```powershell
terraform -chdir=Infrastructure/terraform fmt -check
terraform -chdir=Infrastructure/terraform init
terraform -chdir=Infrastructure/terraform validate
terraform -chdir=Infrastructure/terraform plan -var="api_image=example.invalid/rms-api:validation" -var="web_bucket_name=rms-validation-example" -var="database_password=replace-me"
```

Do not commit real credentials or production `.tfvars` files. Use a remote state backend and a secret manager for deployed environments.

## 11. Operational references

- `README.md`: repository setup and security overview
- `Documentation/architecture.md`: request flow and architectural boundaries
- `Documentation/operations.md`: database releases, health checks, backups, and incidents
- `Deployment/docker-compose.yml`: local PostgreSQL, Mailpit, API, and web services

## Validation sign-off

Record the validation date, environment, commit SHA, and results here when promoting a build:

| Check | Result | Date | Commit |
| --- | --- | --- | --- |
| Database release and verification | Pending | | |
| RLS security suite | Pending | | |
| API build and boot check | Pending | | |
| Frontend tests and build | Pending | | |
| CI workflow | Pending | | |
| Terraform validate and plan | Pending | | |
