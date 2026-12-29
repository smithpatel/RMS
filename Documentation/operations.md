# Operations

## Health checks

- `GET /api/v1/health` checks process health.
- `GET /api/v1/health/ready` checks database readiness.
- `node Source/Backend/recruitment-api/scripts/boot-check.mjs` validates startup, readiness, and deny-by-default authorization.

## Database release procedure

1. Back up the target database.
2. Run the release runner with the migrator connection.
3. Apply data scripts with the platform connection.
4. Run schema verification.
5. Deploy the API only after verification passes.

For a fresh self-hosted PostgreSQL database, set `RELEASE_LEDGER_DATABASE_URL`
to a privileged administrative connection for the release runner. The ledger
is protected by forced RLS before its platform policy is installed. Restrict
this credential to the release process; do not provide it to the API.

```powershell
npm run db:release -- --runner psql
npm run db:release -- --runner psql --data
npm run db:verify
```

Release SQL files are immutable after application. Add a new numbered script for every correction.

## Incident controls

Disable workers before investigating a notification storm. Revoke interview tokens through the interview domain workflow. Do not delete audit or outbox rows during an incident. Rotate database and storage credentials through the secret manager, then restart API workers so the new configuration is loaded.

## Backups and retention

Production PostgreSQL uses encrypted storage, automated backups, and deletion protection. Object storage is private, versioned, and accessed through presigned URLs. Retention and purge jobs must preserve legal-hold and audit requirements before deleting assets.
