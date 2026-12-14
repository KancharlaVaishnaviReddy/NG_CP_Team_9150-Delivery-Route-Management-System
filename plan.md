# Delivery Route Management System — Implementation Plan

## Product scope and architecture

Build the complete application in the user's requested three-folder structure. `frontend/` is a React + TypeScript dispatcher console and installable driver PWA; `backend/` is a Java 21 / Spring Boot service with compatible REST endpoints and WebSockets; `database/` documents the JDBC schema and PostgreSQL persistence. Use PostgreSQL/PostGIS through Docker Compose for full-stack local operation; keep SQLite as an optional lightweight development/test adapter. The Manus-managed database is MySQL-compatible and cannot satisfy the requested PostgreSQL/PostGIS stack, so the shipped app uses `APP_DATABASE_URL` and the Compose PostGIS service, not silently target the managed MySQL instance. Run asynchronous optimization jobs through the Spring Boot application executor. Keep the project self-contained: root Docker Compose, environment example, scripts, CI checks, tests, README and zip.

Implement Release 1 and Release 2 as an integrated local application. Release 1 includes role-based authentication (Admin, Dispatcher, Driver), order CRUD and CSV import, driver/vehicle/depot management, capacity/time-window route optimization with unassigned reasons, manual route editing and publishing, driver PWA with navigation links, delivered/failed status, proof photo and offline queue, shift-limited consent-aware location tracking, dispatcher live map, failed-delivery rescheduling and daily summary. Release 2 adds unique expiring customer tracking links, notification settings and configurable SMS/email/push providers, signature capture and richer proof, traffic/provider-aware re-routing hooks, and management analytics. External providers are configurable and disabled unless configured; map functionality uses Leaflet/OSM and an OSRM-compatible routing adapter with a deterministic local fallback. Do not imply that unavailable third-party credentials or real GPS connectivity are active.

Backend modules: `auth`, `orders`, `fleet`, `routes`, `optimization`, `tracking`, `proofs`, `customers`, `notifications`, `reports`, `audit`, `health`. Use Spring Boot REST controllers, JDBC schema initialization, short-lived JWT access tokens and refresh tokens, BCrypt-compatible password hashing, role checks on protected routes, rate limits on authentication, and audit records for sensitive changes. Use signed, expiring proof access; random high-entropy tracking tokens that stop working after delivery/expiry; validate upload type/size; store local proof files for local runs and allow an S3-compatible adapter via configuration. Location collection starts only during a driver shift after recorded consent; retain location logs for 90 days via a cleanup command. PostGIS stores geographic points with GiST indexes; all application coordinates are validated as latitude/longitude. Never commit credentials.

Optimization is implemented as an asynchronous deterministic nearest-feasible route assignment with vehicle capacity and delivery-window screening; route recalculation uses Haversine distance, 30 km/h travel estimates, service times, depot return, and validates route capacity, time windows and driver shift limits. Job status and results are persisted in the application database.

## Project structure

```text
routely/
├── frontend/                 # React, TypeScript, PWA, dispatcher/driver/customer UIs
├── backend/                  # Spring Boot REST API, auth, route planning and services
├── database/                 # JDBC schema notes and seed configuration
├── scripts/                  # setup, dev, seed, backup/retention helpers
├── tests/                    # backend/API, optimization and frontend tests
├── docker-compose.yml        # Java API, PostGIS and frontend
├── .env.example
├── plan.md
├── TODO.md
└── README.md
```

Use Vite as the single Preview-facing frontend server (port 3000) and proxy `/api` and `/ws` to Spring Boot (port 8000). In production Docker, serve the built frontend through Nginx and reverse proxy so all paths remain same-origin. The local README explains Java/Node/Docker prerequisites, environment setup, seed/demo credentials, start/stop, tests, and optional provider configuration.

## Design direction

- **Design Movement:** A dark, control-room interpretation of the supplied TitanX reference: high-contrast operational software with selective magenta/red light and glass-like surfaces.
- **Core Principles:** Dense but readable at-a-glance operations; clear separation between urgent and routine states; restrained glow only for meaningful actions; responsive layouts that preserve field usability.
- **Color Philosophy:** Charcoal/near-black surfaces keep maps and route states prominent; warm red and magenta denote focus, active routes and primary actions; green, amber and muted slate distinguish delivery, warning and neutral states without relying on hue alone.
- **Layout Paradigm:** Persistent narrow left rail and compact top command bar frame an expansive, asymmetrical work area; dispatcher views pair a data rail with a dominant map; mobile driver flows become full-width, single-task screens.
- **Signature Elements:** Fine low-contrast grid texture in shell backgrounds; small red-magenta route/status glows; frosted dark panels with crisp hairline borders and purposeful map overlays.
- **Interaction Philosophy:** Fast, deterministic operational actions with visible save/job feedback, accessible keyboard controls, explicit confirmation for destructive actions, and clear offline/sync state.
- **Animation:** Short 140–220 ms opacity/position transitions; restrained glow on primary/active controls; route/job progress feedback; honor reduced-motion settings; no decorative looping motion that distracts from dispatch.
- **Typography System:** Inter (or a compatible system sans) for UI and data, with strong compact headings, tabular numerals for metrics, and readable minimum body sizes for drivers.
- **Brand Essence:** “Routely keeps dispatch, drivers and customers aligned from assignment to proof.” Personality: precise, calm, dependable.
- **Brand Voice:** Short action-first operational copy. Examples: “Routes ready to publish.” / “Location sharing pauses when your shift ends.”
- **Wordmark & Logo:** A custom route-pin/turn-mark monogram paired with the Routely wordmark, drawn as an inline SVG and not a stock icon.
- **Signature Brand Color:** Electric magenta `#E6418B`, balanced with deep red `#D83245` and charcoal `#0D1015`.

## Serving and data flow

The frontend calls same-origin REST/JSON endpoints and a WebSocket for live tracking. Spring Boot validates API requests and enforces JWT identity and role policy; domain services implement route, proof, notification and retention behavior; JDBC persists to PostgreSQL. Location pings are persisted and broadcast to subscribed dispatchers over WebSockets. The PWA queues only safe driver status/location actions offline and retries them idempotently when connected. Customer token routes expose only that order's public progress and expire on completion. Provider adapters (OSRM, SMTP, SMS, FCM, S3-compatible storage) read environment values at runtime and fail clearly when unconfigured.

## Material constraints

The sandbox has Node and Java but no Docker CLI. Validate the frontend and Spring Boot API with the tools available; provide Docker Compose as the canonical full local PostgreSQL/PostGIS run path and report any infrastructure-dependent checks that cannot be run here. Avoid using a MySQL-only managed database for a PostgreSQL/PostGIS application. Do not publish the app unless separately requested. The ZIP is the requested deliverable and should contain source/config/docs but exclude `.env`, credentials, node_modules, virtualenvs, upload data, databases, caches and build artifacts.
