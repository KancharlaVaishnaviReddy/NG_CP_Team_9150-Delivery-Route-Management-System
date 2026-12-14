# Routely Java API

Java 21 / Spring Boot 3.4 backend replacement for the former FastAPI service. HTTP endpoints remain under `/api/v1`; `/health` checks database availability, and OpenAPI and Swagger UI are available at `/openapi.json` and `/docs`.

## Run locally

```sh
cd backend
APP_DATABASE_URL=sqlite:///./routely-dev.db \
SEED_ADMIN_EMAIL=admin@example.com \
SEED_ADMIN_PASSWORD='a-unique-password-at-least-12-chars' \
./mvnw spring-boot:run
```

The application initializes all 16 domain tables from `src/main/resources/schema.sql`. If `APP_DATABASE_URL` is a relative SQLite URL, the DB is located under `backend/`. PostgreSQL accepts either the legacy `postgresql+psycopg://...` URL or a JDBC `jdbc:postgresql://...` URL; in Compose the JDBC URL points at `postgis` and credentials are supplied separately by `POSTGRES_USER` / `POSTGRES_PASSWORD`.

## Configuration

Supported environment values include:

- Database/auth: `APP_DATABASE_URL`, `JWT_SECRET`, `JWT_ACCESS_MINUTES` (30), `JWT_REFRESH_DAYS` (14), `CORS_ORIGINS`, `COOKIE_SECURE`, `COOKIE_SAMESITE`.
- Files: `UPLOAD_DIR`, `MAX_UPLOAD_BYTES` (8 MiB), `MAX_CSV_BYTES` (5 MiB).
- Routing/tracking: `TRACKING_TOKEN_HOURS` (24), `GEOCODER_URL`, `GEOCODER_USER_AGENT`.
- Seed: `SEED_ADMIN_NAME`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`; optional `SEED_DEMO_DATA`, `SEED_DRIVER_EMAIL/PASSWORD`, `SEED_DISPATCHER_EMAIL/PASSWORD`, `SEED_DEPOT_NAME`, `SEED_VEHICLE_LABEL`.
- Optional notification-provider credentials continue to be environment-only (SMTP, Twilio and push webhook variables). The API never returns secrets.

If the admin seed values are absent, no initial administrator is silently created. The refresh cookie is named `routely_refresh`, HttpOnly, scoped to `/api/v1/auth`, and rotated on refresh; clients may alternatively post `refresh_token` JSON.

## Endpoints and behavior

Auth (`/auth/login`, `/refresh`, `/logout`, `/me`, `/users`), geocode, customer/order/fleet CRUD and CSV import, audit logs, route optimization/polling, route and stop lifecycle, public tracking, driver consent/shift/location, tracking driver cards, proof upload/download, dashboard, analytics, daily/performance reports and notification settings/send are implemented. Role restrictions mirror the prior API (admin/dispatcher/driver). Errors use `{"detail": ...}` responses and preserve the common HTTP status behavior.

Distance/recalculation uses the original Haversine radius (6371.0088 km), 30 km/h travel estimate, per-stop service time, delivery-window waits, depot return, capacity and driver-shift checks. Optimization is asynchronous (`queued` → `running` → `completed`/`failed`) and returns deterministic nearest-feasible routes and unassigned reasons. **Known parity difference:** the previous Python backend used an OR-Tools CVRPTW solver; this Java replacement currently uses a deterministic nearest-feasible heuristic. Assignments and route quality can therefore differ, even though the API shape, capacity, service windows and shift constraints are preserved. Exact solver parity remains outstanding.

## Compose and persistence

From repository root, `docker compose up --build` builds a multi-stage Java 21 image, waits for PostgreSQL/PostGIS, initializes the schema and seeds configured accounts. PostgreSQL and proof uploads remain in named volumes. Redis, Celery and Python migrations are no longer required. For important pre-existing PostgreSQL deployments, take a database backup before switching runtime and test startup against a disposable copy of the actual legacy database first; this release initializes missing tables but does not import data from SQLite files. Docker/PostgreSQL Compose startup has not been exercised in the current build environment.

## Build

```sh
./mvnw -DskipTests package
java -jar target/routely-api-1.0.0.jar
```
