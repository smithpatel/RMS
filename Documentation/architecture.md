# Architecture

## Request path

```mermaid
flowchart LR
  Browser[React PWA] -->|OIDC JWT or interview token| API[NestJS API]
  API --> Context[Request and tenant context]
  Context --> Guards[Auth, permission, entitlement guards]
  Guards --> Service[Domain service]
  Service --> Tx[Tenant transaction]
  Tx --> RLS[(PostgreSQL RLS)]
  Service --> Outbox[Transactional outbox]
  Outbox --> Workers[Notification and event workers]
  Browser -->|Presigned upload| Storage[(Private object storage)]
```

## Boundaries

The shared package is the contract boundary. Controllers validate input and apply permissions; services perform object-level checks and transaction work. Database access is tenant-scoped by default. RLS is the final isolation boundary, not a replacement for service authorization.

Interview execution uses immutable question snapshots. Candidate endpoints return only `CandidateQuestionView`; reviewer endpoints use separate reviewer contracts. Raw interview tokens are returned only during invitation creation and are never logged or persisted.

## Data consistency

Domain mutations, audit records, notifications, and outbox events are committed in the same tenant transaction. External work is performed by workers after commit. File uploads follow a request, direct storage upload, and completion-confirmation sequence.
