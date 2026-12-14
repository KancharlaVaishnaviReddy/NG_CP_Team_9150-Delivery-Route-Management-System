# Delivery application outcomes

- [ ] **Authentication and role enforcement** — Users can log in and refresh/expire sessions using hashed passwords and JWTs. Admins manage users and settings; Dispatchers manage orders, routes and fleet operations; Drivers can access only their assigned routes and submit delivery/tracking updates. Protected APIs enforce roles, sensitive actions are audited, and invalid login attempts are rate-limited.

- [ ] **Order/customer management and imports** — Admins and Dispatchers can create, view, edit and cancel delivery orders, with validated addresses, geocoded coordinates, demand, service duration, priority and delivery windows. CSV import reports row-level validation errors without silently dropping records. Customers are associated with multiple orders and order data is searchable/filterable.

- [ ] **Drivers, vehicles and depots** — Admins can create/update/deactivate drivers, vehicles and depots, and record availability, vehicle weight/volume capacity, depot operating hours and location. Dispatchers can assign only eligible drivers/vehicles/depot combinations.

- [ ] **Route optimization and background job state** — Dispatchers can request CVRPTW optimization from selected orders, eligible drivers/vehicles and depots. The solver respects weight and volume capacity, time windows, service durations, driver shifts and depot start/end; it has a bounded run time; optimization runs asynchronously with visible progress/status; routes include ordered stops, ETAs, distances and baseline comparison; infeasible orders return unassigned with reasons.

- [ ] **Manual route planning, validation and publication** — Dispatchers can reorder stops, move a stop/order between routes, assign or unassign work, and publish a route to a driver. Edits are persisted and revalidated against capacity/time-window rules; a driver sees only their published/current assignment.

- [ ] **Driver PWA and delivery workflow** — Drivers can view their active shift and route, inspect stop details, open a navigation link, mark a stop delivered or failed, choose a failure reason, reschedule or retry failed deliveries, and capture photo/signature/notes as proof. Safe status/location submissions queue offline and sync idempotently on reconnection; the interface communicates network and sync state.

- [ ] **Shift consent, live tracking and retention** — Drivers are informed about location collection and consent is recorded. Location updates are accepted only during active shifts and only for the authenticated driver; dispatchers see current driver positions over live updates; latest points use Redis when available and periodic snapshots persist to PostGIS. A retention command removes/archives location data after 90 days.

- [ ] **Proof access and file handling** — Proof photos/signatures are validated for size and MIME type, stored outside database blobs, and retrieved with signed expiring URLs or an authenticated local-storage route. Public order tracking never exposes proof or unrelated customer data.

- [ ] **Customer tracking (Release 2)** — Each eligible order can issue a random, hard-to-guess tracking link that shows limited current status/ETA and expires after delivery or configured expiry. Invalid, expired and delivered tokens cannot access private order details.

- [ ] **Notifications (Release 2)** — Notification events and delivery outcomes are recorded, templates/settings can be managed, and configurable email/SMS/push adapters send updates when the relevant provider is configured. Missing credentials are reported as unconfigured rather than falsely marked sent; retries are bounded and observable.

- [ ] **Re-routing and analytics (Release 2)** — Dispatchers can trigger re-optimization for urgent orders, cancellations or delay events, preserving explicit manual overrides where possible. Analytics report on-time rate, distance/fuel proxy, planning time, deliveries per driver, failures and cost-per-delivery inputs with clear period filters and data definitions.

- [ ] **Daily reports and operational overview** — Dispatchers/Admins can see the daily summary of orders, completed/failed/unassigned work, active drivers/routes, distance and on-time performance; reports use persistent records and respond to date filters.

- [ ] **PostGIS schema, migrations and seeds** — The database folder contains relational constraints/indexes, PostGIS geographic columns with spatial indexes, Alembic migrations and a repeatable seed command. Fresh initialization and migration upgrade paths are documented; seed defaults never overwrite user edits.

- [ ] **Integrated installation and delivery** — The repository has `frontend/`, `backend/`, `database/`, Docker Compose for PostgreSQL/PostGIS and Redis plus API/worker services, `.env.example`, usable tests and a complete README with required software, dependency installation, env setup, migrations, startup, access/test steps and optional integrations. A clean source ZIP excludes secrets, local data, dependency caches and build output.
