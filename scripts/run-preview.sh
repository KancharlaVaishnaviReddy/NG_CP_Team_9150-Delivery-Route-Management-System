#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export APP_DATABASE_URL="${APP_DATABASE_URL:-jdbc:sqlite:/tmp/routely-preview.db}"
export JWT_SECRET="${JWT_SECRET:-routely-local-preview-only-change-before-deployment-2026}"
export COOKIE_SECURE="${COOKIE_SECURE:-true}"
export COOKIE_SAMESITE="${COOKIE_SAMESITE:-none}"
export CORS_ORIGINS="${CORS_ORIGINS:-http://localhost:3000}"
export SEED_ADMIN_EMAIL="${SEED_ADMIN_EMAIL:-admin@routely.local}"
export SEED_ADMIN_PASSWORD="${SEED_ADMIN_PASSWORD:-RoutelyPreview-ChangeMe-2026}"
export SEED_DEMO_DATA="${SEED_DEMO_DATA:-true}"
export SERVER_PORT="${SERVER_PORT:-8000}"
exec python3 "$ROOT/scripts/preview_runner.py"
