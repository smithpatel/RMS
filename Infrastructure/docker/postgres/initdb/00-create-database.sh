#!/bin/bash
# =============================================================================
# Local development bootstrap - runs ONCE when the postgres volume is empty.
# -----------------------------------------------------------------------------
# Creates the cluster-level roles and the `rms` database by executing the real
# release script 001_create_database.sql, so local development exercises the
# same script that production uses.
#
# Passwords come from container environment variables supplied by
# Deployment/docker-compose.yml. They are local-only defaults and are never
# used outside a developer machine.
#
# Everything after 001 is applied by `npm run db:release`, which records
# checksums in rms.release_script_history.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="/release/Initial/Database Scripts/01_DatabaseCreation"

echo "[rms-initdb] Creating roles and database from 001_create_database.sql"

psql -v ON_ERROR_STOP=1 \
     --username "${POSTGRES_USER}" \
     --dbname postgres \
     -v owner_password="${RMS_OWNER_PASSWORD}" \
     -v app_password="${RMS_APP_PASSWORD}" \
     -v platform_password="${RMS_PLATFORM_PASSWORD}" \
     -v migrator_password="${RMS_MIGRATOR_PASSWORD}" \
     -f "${SCRIPT_DIR}/001_create_database.sql"

echo "[rms-initdb] Database 'rms' is ready."
echo "[rms-initdb] Next: npm run db:release"
