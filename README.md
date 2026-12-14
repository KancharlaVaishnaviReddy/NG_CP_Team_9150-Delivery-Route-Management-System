# Routely — Delivery Route Management System

Routely is a delivery operations application with dispatcher planning, driver shift workflows, customer tracking, proof of delivery, notifications and analytics.

## Stack

- Frontend: React, TypeScript and Vite (unchanged).
- Backend: Java 21, Spring Boot 3.4, Spring JDBC, JWT and BCrypt.
- Data: PostgreSQL/PostGIS for Compose; SQLite is supported for local development. Schema initialization runs at application startup.

## Requirements and quick start

Install Docker Desktop/Engine with Compose, Node.js (for frontend-only development), and Git. For direct backend runs, install Java 21 (the included Maven Wrapper downloads a compatible Maven version).

1. Copy `.env.example` to `.env`, then replace database/admin/JWT example secrets.
2. Start the full stack:

   ```bash
   docker compose up --build
   ```

   On startup, the API creates the schema, seeds the admin (and optional demo records when `SEED_DEMO_DATA=true`) and listens on port 8000. Open the web application at [http://localhost:3000](http://localhost:3000), API readiness at [http://localhost:8000/health](http://localhost:8000/health), and API docs at [http://localhost:8000/docs](http://localhost:8000/docs).
3. Sign in with `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` from `.env`. Change those credentials before any non-local use.

Useful commands:

```bash
docker compose ps
docker compose logs -f api web
docker compose down
```

`docker compose down -v` deletes PostgreSQL and uploaded-proof volumes. Back up important data before removing volumes.

## Run backend locally

From the project root, use Java 21 and Maven:

```bash
cd backend
APP_DATABASE_URL=sqlite:///./routely-dev.db \
SEED_ADMIN_EMAIL=admin@example.com \
SEED_ADMIN_PASSWORD='a-unique-password-at-least-12-chars' \
./mvnw spring-boot:run
```

The SQLite file is created in `backend/`. For PostgreSQL, set `APP_DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/routely` (the compatibility Python URL form is translated to JDBC), plus `POSTGRES_USER` and `POSTGRES_PASSWORD`. Vite continues to proxy `/api` to port 8000. Frontend-only development remains:

```bash
cd frontend && npm install && npm run dev -- --host 0.0.0.0
```

## Backend capabilities

All application HTTP routes are under `/api/v1` (health is `/health`). The API provides auth and user administration; geocoding; customer/order CRUD and bounded CSV import; driver, vehicle, depot and audit CRUD; asynchronous optimization jobs; route CRUD, stop editing/reordering/moving, publish/reoptimize and public tracking; driver consent, shifts and location; proof uploads; dashboard/analytics/reports; and notification settings/send. See [backend/README.md](backend/README.md) for configuration and API notes.

Route distance uses Haversine distance with Earth radius 6371.0088 km. Dispatch recalculation estimates travel at 30 km/h, applies service windows, returns to depot and checks vehicle capacity and shift duration. Optimization jobs use deterministic nearest-feasible allocation with capacity and delivery-window checks.

## Configuration and privacy

The application honors `APP_DATABASE_URL`, `JWT_SECRET`, `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS`, `CORS_ORIGINS`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `UPLOAD_DIR`, `MAX_UPLOAD_BYTES`, `MAX_CSV_BYTES`, `TRACKING_TOKEN_HOURS`, seed variables and geocoder settings. Browser refresh tokens use the `routely_refresh` HttpOnly cookie at `/api/v1/auth`; JSON refresh-token fallback remains supported. Proof files persist in the configured upload directory. Tracking writes require a current consent and active shift.

Optional email/SMS/push providers require deployment-specific configuration. Do not treat an unconfigured channel as delivered. Use HTTPS, a strong JWT secret, restricted CORS, secure cookies and suitable backups in production. Review applicable privacy obligations before deployment; this project is not a compliance certification.
