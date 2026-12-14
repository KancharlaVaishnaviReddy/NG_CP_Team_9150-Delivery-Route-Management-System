# Routely

**Delivery Route Management System**

A unified full-stack web and PWA platform that automates last-mile delivery, from order intake and route optimization to live driver tracking, proof of delivery and daily reporting.

Routely connects **Admins**, **Dispatchers** and **Drivers** inside a single role-based system, while giving customers a secure public tracking view for their deliveries.

## Table of Contents

- [Problem Statement](#problem-statement)
- [Proposed Solution](#proposed-solution)
- [Key Features](#key-features)
- [Core Modules](#core-modules)
- [Technology Stack](#technology-stack)
- [System Architecture & Workflow](#system-architecture--workflow)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Configuration & Security](#configuration--security)
- [API Overview](#api-overview)
- [Goals & Future Work](#goals--future-work)
- [Team & Academic Details](#team--academic-details)
- [References](#references)

## Problem Statement

Manual delivery planning creates bottlenecks across dispatch teams, drivers and customers:

| Challenge | Impact |
| --- | --- |
| **Slow manual planning** | Building routes with spreadsheets and phone calls takes hours and causes duplicate entries or missed orders. |
| **Inefficient routing** | Hand-planned routes often overlook vehicle capacity, delivery time windows and driver shift durations, increasing fuel usage and late deliveries. |
| **No real-time visibility** | Dispatchers can't see driver progress live, and customers can't track their order status. |
| **Poor accountability** | Failed deliveries and proof of delivery (POD) are recorded inconsistently, leading to disputes and weak reporting. |

## Proposed Solution

Routely digitizes the end-to-end delivery lifecycle in one role-based platform:

1. **Order Management:** Dispatchers create orders manually or via CSV import, with OpenStreetMap/Nominatim address geocoding.
2. **Automated Route Optimization:** An asynchronous Java nearest-feasible heuristic builds routes while enforcing vehicle capacity, delivery time windows, service times, depot return and driver shift limits.
3. **Live Tracking:** Active driver GPS pings appear on an interactive dispatcher map in real time (only when shift and tracking consent are active).
4. **Driver PWA & Proof of Delivery:** Drivers run routes from a mobile-friendly PWA, capture recipient signatures and optional photos, and queue stop updates offline when connectivity drops.

## Key Features

- **Role-Based Access Control:** Dedicated workflows for `admin`, `dispatcher` and `driver` accounts, secured with JWT access tokens, `routely_refresh` HttpOnly refresh cookies and BCrypt password hashing.
- **Order Intake & Bounded CSV Import:** Create, edit, cancel and bulk-import orders (up to `MAX_CSV_BYTES`, default 5 MiB) with automatic geocoding.
- **Nearest-Feasible Route Heuristic:** Calculates Haversine distances (Earth radius `6371.0088 km`, estimated speed `30 km/h`), checks vehicle capacities, applies delivery window waits, accounts for per-stop service minutes and depot return, and reports unassigned orders with reasons.
- **Manual Route Editing:** Reorder stops, add stops to draft routes, reassign drivers/vehicles/depots and publish routes with one-time customer tracking tokens.
- **Driver PWA & Offline Sync:** Installable PWA (`manifest.webmanifest` + `sw.js`) with shift start/end, stop status updates (`delivered`, `failed`, `rescheduled`) and signature/photo proof uploads.
- **Live Map & Public Tracking:** Leaflet + OpenStreetMap dispatcher board with WebSocket location updates, plus token/reference-based public order tracking.
- **Analytics & Daily Reports:** Delivery rates, average delivery duration, per-driver breakdowns and daily summary metrics powered by Recharts.

## Core Modules

| Module | Responsibilities |
| --- | --- |
| **Authentication & Admin** | JWT login/refresh/logout, BCrypt hashing, role enforcement (`admin`, `dispatcher`, `driver`), user management and audit logs. |
| **Order Management** | Customer & order CRUD, bounded CSV import, status lifecycle (`pending`, `assigned`, etc.) and Nominatim geocoding. |
| **Fleet & Depots** | Drivers (shift limits), vehicles (capacity & type) and depots (origin/return coordinates). |
| **Route Optimization & Editing** | Async jobs (`queued` → `running` → `completed`/`failed`), route CRUD, stop reordering and publishing. |
| **Driver PWA & Proof of Delivery** | Shift & consent tracking, stop execution, failed-delivery reasons, signature/photo POD storage and offline queueing. |
| **Live Tracking, Notifications & Reports** | Live driver cards, WebSocket location broadcasts, public tracking endpoint, daily/analytics reports and configurable email/SMS/push channels. |

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Custom CSS, React Router, TanStack React Query, Leaflet & React-Leaflet (OpenStreetMap), Recharts, Lucide Icons |
| **Backend** | Java 21, Spring Boot 3.4, Spring JDBC, Spring WebSocket, Spring Security Crypto (BCrypt), JJWT (`0.12.6`), Apache Commons CSV, SpringDoc OpenAPI (Swagger UI) |
| **Database** | PostgreSQL / PostGIS (`postgis/postgis:16-3.4`) for Docker Compose; SQLite (`sqlite-jdbc`) for local development; startup schema initialization (`schema.sql`, 16 tables) |
| **Infrastructure & Tools** | Docker, Docker Compose, Nginx (serving the built frontend), Maven Wrapper (`mvnw`), Vitest, Makefile |

## System Architecture & Workflow

### End-to-End Delivery Workflow

```mermaid
flowchart LR
    A[1. Add / Import Orders] --> B[2. Geocode & Validate]
    B --> C[3. Async Route Optimization]
    C --> D[4. Review, Edit & Publish]
    D --> E[5. Driver Shift & Delivery + POD]
    E --> F[6. Live Map & Daily Reports]
```

### Asynchronous Route Optimization

Optimization requests run in an in-process two-thread Java `ExecutorService`, so HTTP requests return immediately while routes are computed.

```mermaid
sequenceDiagram
    participant Web as Web App (React)
    participant API as Spring Boot API
    participant DB as PostgreSQL / SQLite
    participant Exec as Java Executor (2 threads)
    participant Heuristic as Nearest-Feasible Heuristic

    Web->>API: POST /api/v1/routes/optimize
    API->>DB: Save optimization_jobs record (status: queued)
    API-->>Web: 202 Accepted (job_id + /api/v1/jobs/{id})
    Note over API,Exec: Submitted after DB commit
    API->>Exec: Submit job
    Exec->>DB: Mark status = running & load eligible orders, fleet, depot
    Exec->>Heuristic: Run nearest-feasible capacity, window & shift checks
    Heuristic-->>Exec: Computed routes + unassigned orders
    Exec->>DB: Save routes, stops, ETAs & mark job completed
    Web->>API: GET /api/v1/jobs/{id} (poll)
    API-->>Web: Return job status, routes & unassigned reasons
```

## Project Structure

```text
routely/
├── backend/
│   ├── Dockerfile
│   ├── pom.xml
│   ├── mvnw / mvnw.cmd
│   └── src/
│       ├── main/java/com/routely/api/   # Spring Boot controllers, optimization heuristic, security, WebSocket & seeding
│       ├── main/resources/
│       │   ├── application.properties
│       │   └── schema.sql               # 16 domain tables + indexes initialized at startup
│       └── test/java/com/routely/api/   # Backend unit/compatibility tests
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   ├── public/                          # PWA manifest.webmanifest, sw.js & icons
│   └── src/
│       ├── components/                  # MapView (Leaflet) & shared UI components
│       ├── lib/                         # API client, auth helpers & React Query hooks
│       └── pages/                       # Overview, Orders, Planner, Driver PWA, Tracking, Fleet & Analytics
├── database/
│   └── README.md                        # Schema initialization & migration notes
├── scripts/
│   ├── check_env.py                     # Validates required secrets in .env before Compose startup
│   └── package_project.py
├── docker-compose.yml                   # PostGIS + Spring Boot API + Nginx Frontend
├── Makefile                             # Helper targets: init, up, down, logs, test, package
└── .env.example                         # Environment variable template
```

## Getting Started

### Prerequisites

- **Docker & Docker Compose** (recommended for full-stack setup)
- **Java 21** (to run the backend directly; Maven Wrapper `./mvnw` is included)
- **Node.js & npm** (to run the frontend directly)
- **Python 3** (optional, for `Makefile` environment checks)

### Quick Start with Docker Compose

**1. Create your environment file**

```bash
cp .env.example .env
```

> [!IMPORTANT]
> Replace all placeholder passwords and secrets in `.env`, notably `POSTGRES_PASSWORD`, `JWT_SECRET` (at least 32 characters) and `SEED_ADMIN_PASSWORD` (at least 12 characters).

**2. Build and start all services**

```bash
docker compose up --build
```

Or use the `Makefile`, which also runs `scripts/check_env.py`:

```bash
make up
```

**3. Access the application**

| Service | URL |
| --- | --- |
| Web Application | http://localhost:3000 |
| API Health Check | http://localhost:8000/health |
| Swagger UI (API Docs) | http://localhost:8000/docs |
| OpenAPI Spec | http://localhost:8000/openapi.json |

**4. Sign in**

Use the `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` configured in `.env`.

With `SEED_DEMO_DATA=true`, sample dispatcher, driver, depot, vehicle and order records are also created on startup.

**Common Docker commands**

```bash
docker compose ps
docker compose logs -f api web
docker compose down        # Stop containers (keeps volumes)
docker compose down -v     # Stop containers and delete database/upload volumes
```

### Running Locally (Without Docker)

#### 1. Start the backend (SQLite)

**macOS / Linux**

```bash
cd backend
APP_DATABASE_URL=sqlite:///./routely-dev.db \
SEED_ADMIN_EMAIL=admin@routely.local \
SEED_ADMIN_PASSWORD='ChangeMe-Admin-2026!' \
./mvnw spring-boot:run
```

**Windows PowerShell**

```powershell
cd backend
$env:APP_DATABASE_URL = "sqlite:///./routely-dev.db"
$env:SEED_ADMIN_EMAIL = "admin@routely.local"
$env:SEED_ADMIN_PASSWORD = "ChangeMe-Admin-2026!"
.\mvnw.cmd spring-boot:run
```

To run against PostgreSQL instead, set `APP_DATABASE_URL=jdbc:postgresql://localhost:5432/routely` (or `postgresql+psycopg://...`) along with `POSTGRES_USER` and `POSTGRES_PASSWORD`.

#### 2. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

The Vite dev server runs on port `3000` and proxies `/api` and `/ws` requests to `http://localhost:8000`.

### Running Tests

```bash
# Backend tests
cd backend && ./mvnw test

# Frontend tests (from the repository root)
cd frontend && npm test -- --run
```

Or run `make test` from the repository root.

## Configuration & Security

Key environment variables, defined in [`.env.example`](.env.example):

| Variable | Purpose | Default / Example |

| `APP_DATABASE_URL` | PostgreSQL or SQLite connection URL | `sqlite:///./routely-dev.db` / JDBC Postgres |
| `JWT_SECRET` | HMAC secret for signing JWTs (min 32 chars) | **Required** |
| `JWT_ACCESS_MINUTES` / `JWT_REFRESH_DAYS` | Token lifetimes | `30` / `14` |
| `CORS_ORIGINS` | Allowed frontend origins | `http://localhost:3000` |
| `COOKIE_SECURE` / `COOKIE_SAMESITE` | Refresh cookie flags (`routely_refresh`) | `false` / `lax` |
| `UPLOAD_DIR` / `MAX_UPLOAD_BYTES` | Proof-of-delivery storage & size limit | `./uploads` / `8388608` (8 MiB) |
| `MAX_CSV_BYTES` | Order CSV import size limit | `5242880` (5 MiB) |
| `TRACKING_TOKEN_HOURS` | Customer tracking link expiration | `24` |
| `GEOCODER_URL` / `GEOCODER_USER_AGENT` | Nominatim endpoint & User-Agent | Nominatim search URL |
| `SEED_*` | Initial admin and optional demo accounts | See `.env.example` |
| `SMTP_*`, `TWILIO_*`, `PUSH_WEBHOOK_*` | Optional email, SMS and push providers | Disabled unless configured |

Location pings are accepted only when the driver has both an active shift and recorded tracking consent.

> [!WARNING]
> For production, enable HTTPS, set `COOKIE_SECURE=true`, use a strong random `JWT_SECRET`, restrict `CORS_ORIGINS`, and back up PostgreSQL and upload volumes regularly.

## API Overview

All application endpoints are served under `/api/v1` (with `/health` at root). Interactive documentation is available at `/docs` when the backend is running.

| Area | Endpoints |
| --- | --- |
| **Auth & Users** | `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`, `/api/v1/auth/users` |
| **Orders & Customers** | Order CRUD, bounded CSV import, customer CRUD, `/api/v1/geocode` |
| **Fleet & Depots** | Drivers, vehicles, depots and audit logs |
| **Routing & Optimization** | `POST /api/v1/routes/optimize`, `GET /api/v1/jobs/{id}`, route CRUD, stop addition/reordering, route publishing |
| **Driver & Tracking** | Shift start/end, tracking consent, `POST /api/v1/tracking/location`, `GET /api/v1/tracking/drivers`, `GET /api/v1/public/track/{token}` |
| **Proofs, Reports & Notifications** | Proof upload/download, dashboard metrics, analytics, daily reports, notification settings/dispatch |

For backend implementation details, see [`backend/README.md`](backend/README.md).

## Goals & Future Work

### Project Goals

- Reduce manual route planning time from hours to minutes.
- Target a **15–25% reduction** in route distance/fuel consumption and **95%+ on-time delivery**.

These are target metrics. Empirical field benchmarking has not yet been measured.

### Roadmap

- [ ] Benchmark route quality and delivery KPIs against an OR-Tools CVRPTW solver to evaluate solver parity.
- [ ] Replace the in-process two-thread executor with durable background job processing.
- [ ] Enable and test end-to-end customer/dispatcher notifications (SMTP, Twilio SMS, push webhooks).
- [ ] Evaluate traffic-aware dynamic rerouting.
- [ ] Consider a native mobile app only if Driver PWA background tracking proves insufficient.

## Team & Academic Details


| **Program** | Next Gen Employability Program: Java Full Stack & AI Engineering |
| **Team ID** | `NG_CP_Team_9150` |
| **Institution** | Geethanjali College of Engineering and Technology |
| **Team Members** | Bandaru Likhitha, Kancharla Vaishnavi Reddy, Annamraj Spandana |

Educational project content curated from online and offline resources for academic and learning purposes only.

## References

- [Spring Boot Documentation](https://spring.io/projects/spring-boot)
- [React Documentation](https://react.dev)
- [PostGIS Documentation](https://postgis.net/documentation)
- [Google OR-Tools (Optimization Reference)](https://developers.google.com/optimization)
