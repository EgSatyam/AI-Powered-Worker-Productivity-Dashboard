-- Workers: 6 workers with id and name
CREATE TABLE IF NOT EXISTS workers (
  worker_id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

-- Workstations: 6 stations with id and name/type
CREATE TABLE IF NOT EXISTS workstations (
  station_id TEXT PRIMARY KEY,
  name TEXT NOT NULL
);

-- AI events from CCTV/computer vision
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  worker_id TEXT NOT NULL,
  workstation_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  confidence REAL NOT NULL,
  count INTEGER DEFAULT 1,
  source_event_id TEXT UNIQUE,
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (worker_id) REFERENCES workers(worker_id),
  FOREIGN KEY (workstation_id) REFERENCES workstations(station_id)
);

CREATE INDEX IF NOT EXISTS idx_events_timestamp ON events(timestamp);
CREATE INDEX IF NOT EXISTS idx_events_worker ON events(worker_id);
CREATE INDEX IF NOT EXISTS idx_events_workstation ON events(workstation_id);
CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);

-- Optional: for idempotency / duplicate detection (event_id from source system)
CREATE TABLE IF NOT EXISTS event_dedup (
  source_event_id TEXT PRIMARY KEY,
  created_at TEXT DEFAULT (datetime('now'))
);
