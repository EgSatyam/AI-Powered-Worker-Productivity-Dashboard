# AI-Powered Worker Productivity Dashboard

A full-stack web application that ingests AI-generated CCTV/computer-vision events and displays productivity metrics for a factory with 6 workers and 6 workstations.

## Architecture Overview

**Edge → Backend → Dashboard**

- **Edge**: AI-powered CCTV cameras with computer vision produce structured events (e.g. `working`, `idle`, `absent`, `product_count`). These are sent as JSON to the backend (e.g. via HTTP POST).
- **Backend**: Node.js/Express API that:
  - Accepts event payloads at `POST /api/events`
  - Stores events (and optional deduplication) in SQLite
  - Computes worker, workstation, and factory-level metrics on demand
  - Serves the React dashboard (when built) and provides seed/refresh APIs
- **Dashboard**: React (Vite) SPA that fetches metrics from the API and displays factory summary, worker table, workstation table, and filter-by-worker/workstation.

```
[Cameras/CV] --> POST /api/events --> [Express] --> [SQLite]
                                         |
                     GET /api/metrics, /api/workers, /api/workstations
                                         |
                                    [React Dashboard]
```

## Tech Stack

- **Backend**: Node.js, Express, SQLite (better-sqlite3), CORS
- **Frontend**: React 18, Vite
- **Database**: SQLite (file-based; path configurable via `DB_PATH`)

## How to Run Locally

### Option 1: Development (frontend and backend separate)

1. **Backend**
   ```bash
   cd backend
   npm install
   npm start
   ```
   Server runs at `http://localhost:5000`. On first run, the DB is created and seeded automatically.

2. **Frontend**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   App runs at `http://localhost:3000` and proxies `/api` to the backend.

### Option 2: Docker (single container, production-like)

```bash
docker compose up --build
```

Then open **http://localhost:5000** for the dashboard. The image builds the frontend and serves it from the same server. The SQLite DB is persisted in a volume at `/app/data` (see `DB_PATH` in docker-compose).

**Link to the web application**: When running locally in dev mode, use **http://localhost:3000** (Vite dev server). When running via Docker or by serving the built frontend from the backend, use **http://localhost:5000**.

### Seed / refresh dummy data

- **API**: `POST /api/seed` — re-runs seed logic (replaces events, upserts workers/workstations). No auth; evaluators can use this to refresh data.
- **CLI**: From repo root, `node backend/scripts/seedData.js` (uses `backend/db/productivity.db` unless `DB_PATH` is set).

## Database Schema

- **workers**  
  `worker_id` (PK), `name`

- **workstations**  
  `station_id` (PK), `name`

- **events**  
  `id` (PK), `timestamp`, `worker_id`, `workstation_id`, `event_type`, `confidence`, `count`, `source_event_id` (optional, unique for dedup), `created_at`  
  Indexes on `timestamp`, `worker_id`, `workstation_id`, `event_type`.

- **event_dedup**  
  `source_event_id` (PK) — used when ingestion includes `source_event_id` for idempotency.

## API Summary

| Method | Path | Description |
|--------|------|-------------|
| POST   | /api/events   | Ingest one or more events (JSON body: object or array). Optional `source_event_id` for deduplication. Example: `{"timestamp":"2026-01-15T10:15:00Z","worker_id":"W1","workstation_id":"S3","event_type":"working","confidence":0.93,"count":1}` |
| GET    | /api/metrics  | Query params: `type=factory|worker|workstation`, optional `worker_id`, `station_id`, `start_time`, `end_time` (ISO). |
| GET    | /api/workers  | List workers. |
| GET    | /api/workstations | List workstations. |
| POST   | /api/seed     | Refresh dummy data (workers, workstations, events). |

## Metric Definitions

- **Worker**
  - **Total active time**: Sum of segment durations where `event_type = 'working'`.
  - **Total idle time**: Sum of segment durations where `event_type = 'idle'`.
  - **Utilization %**: `100 * active_time / (active_time + idle_time)` (absent segments not in denominator).
  - **Total units produced**: Sum of `count` over events with `event_type = 'product_count'`.
  - **Units per hour**: `total_units_produced / (active_time in hours)`.

- **Workstation**
  - **Occupancy time**: Sum of all segment durations (any event at that station).
  - **Utilization %**: `100 * working_time / occupancy_time`.
  - **Total units produced**: Sum of `count` for `product_count` events at that station.
  - **Throughput rate**: `total_units_produced / (occupancy_time in hours)`.

- **Factory**
  - **Total productive time**: Sum of all workers’ active time.
  - **Total production count**: Sum of all workers’ (or workstations’) units produced.
  - **Average production rate**: `total_production_count / (total_productive_time in hours)`.
  - **Average utilization %**: Mean of workers’ utilization percentages.

**Time segments**: For each worker or workstation, events are ordered by `timestamp`. The duration of a segment is from one event’s timestamp to the next; the segment is attributed to the first event’s type. The last event is assumed to last until the global max timestamp in the dataset (no “infinite” tail). Production events (`product_count`) contribute their `count` to units and still participate in time segmentation.

## Assumptions and Tradeoffs

- **Time attribution**: Duration between two consecutive events is assigned to the *first* event’s state. Last segment ends at the latest event timestamp in the dataset.
- **Absent**: `absent` events are not counted in the utilization denominator (only working + idle).
- **Product count**: Only events with `event_type = 'product_count'` contribute to “units produced”; `count` is the number of units for that event.
- **No auth**: APIs are unauthenticated for this exercise; production would add auth and rate limiting.
- **Single process**: SQLite and in-process seeding are suitable for a single-instance backend; scaling would use a different persistence strategy.

---

## Handling Production Concerns

### Intermittent connectivity

- **Edge → Backend**: Cameras (or an edge gateway) should implement retries with backoff when posting to `POST /api/events`. Optional: a local queue (e.g. in-memory or file-based) that buffers events and flushes when the backend is reachable; batch POST to reduce round-trips.
- **Dashboard → Backend**: Frontend can retry failed `fetch` calls and show a “reconnecting” or “offline” state; optionally cache last-known metrics for display.

### Duplicate events

- **Idempotency**: If the CV pipeline can assign a unique `source_event_id` per event, send it in the JSON. The backend stores it in `event_dedup` and skips inserting the event again if the id was already seen (`INSERT OR IGNORE`), so duplicate POSTs do not create duplicate rows.
- **Without source id**: Duplicates would be stored as separate rows; downstream metrics would double-count. Mitigation: periodic deduplication by (timestamp, worker_id, workstation_id, event_type) or by requiring the producer to send `source_event_id`.

### Out-of-order timestamps

- **Current behavior**: Events are sorted by `timestamp` when computing metrics. If events arrive out of order, the stored order does not matter; the sort ensures correct segment boundaries.
- **Caveat**: If “now” or “end of window” were derived from receipt time instead of event time, late-arriving events could change past segments. This app uses only event `timestamp` and the max event timestamp in the DB as the end of window, so late arrivals that are inserted and have an older timestamp will be correctly ordered when recomputing; no special out-of-order handling is required for correctness.

---

## Extending the System

### Model versioning

- Add a `model_version` (or `pipeline_version`) field to each event (or to a separate “run”/“batch” table). Store it in the `events` table.
- In the UI or API, allow filtering metrics by `model_version` so comparisons (e.g. v1 vs v2) are possible.
- Optionally tag deployments (e.g. env var or config) so the backend can record which version produced which events.

### Detecting model drift

- **Stale metrics**: Compare recent metrics (e.g. last 24h) to a baseline (e.g. previous week or same period last month). Flag if utilization, throughput, or error rates move beyond a threshold.
- **Event distribution**: Track proportions of `working` / `idle` / `absent` over time; significant shifts can indicate changed behavior or sensor/model drift.
- **Confidence**: If the CV pipeline outputs `confidence`, store it and alert when average confidence drops or the distribution of low-confidence events increases.

### Triggering retraining

- Use the above drift signals (e.g. “utilization dropped 20% vs baseline” or “confidence < 0.8 for > 10% of events”) to trigger a workflow: e.g. webhook to an MLOps pipeline, or a job that exports recent events for labeling and retraining.
- Optionally require a human “confirm retrain” step before kicking off the pipeline.

---

## Scaling: 5 → 100+ cameras → multi-site

- **5 cameras**: Current design is sufficient: single Node app, SQLite, one DB file. Ensure `POST /api/events` can accept batches to reduce HTTP overhead.

- **100+ cameras**:  
  - **Ingest**: Put a message queue (e.g. RabbitMQ, Kafka) in front of the API; cameras (or gateways) publish events to the queue; a consumer service reads and writes to the DB. This decouples bursty camera traffic from the DB.  
  - **Database**: Move to PostgreSQL (or similar) for concurrent writes and better querying. Keep the same schema and metric logic; swap the DB layer.  
  - **Compute**: Run multiple API instances behind a load balancer; use a shared DB. Optionally move metric computation to a separate worker or to materialized views / pre-aggregated tables updated as events arrive.

- **Multi-site**:  
  - **Data**: One DB per site (or schema per site) to keep latency and blast radius low; or a single DB with a `site_id` on all tables and all queries filtered by site.  
  - **API**: Add `site_id` (or tenant id) to all relevant APIs; enforce in middleware.  
  - **Dashboard**: Site selector at the top; all API calls include `site_id`. Optionally an “aggregate across sites” view that queries each site’s API or a central analytics DB.

---

## Repository structure

```
├── backend/
│   ├── db/
│   │   ├── schema.sql
│   │   └── database.js
│   ├── routes/
│   │   ├── events.js    # POST /api/events, GET /api/metrics
│   │   ├── seed.js      # POST /api/seed
│   │   └── entities.js  # GET /api/workers, /api/workstations
│   ├── scripts/
│   │   ├── initDb.js
│   │   ├── seedData.js
│   │   └── seedLogic.js
│   ├── services/
│   │   └── metrics.js
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── Dashboard.jsx
│   │   ├── api.js
│   │   ├── main.jsx
│   │   └── index.css, App.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── docker-compose.yml
├── Dockerfile
└── README.md
```

## License

MIT (or as specified by your organization).
