const express = require('express');
const { getDb } = require('../db/database');
const metrics = require('../services/metrics');

const router = express.Router();

/**
 * POST /api/events
 * Ingest one or more AI events (JSON body: single object or array).
 * Optional: source_event_id for idempotency; if provided and duplicate, skip insert.
 */
router.post('/events', (req, res) => {
  const db = getDb();
  const payload = req.body;
  const events = Array.isArray(payload) ? payload : [payload];

  const insert = db.prepare(
    `INSERT INTO events (timestamp, worker_id, workstation_id, event_type, confidence, count, source_event_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertOrIgnore = db.prepare(
    `INSERT OR IGNORE INTO event_dedup (source_event_id) VALUES (?)`
  );

  const results = { accepted: 0, duplicate: 0, invalid: 0, errors: [] };

  const run = db.transaction(() => {
    for (const e of events) {
      const worker_id = e.worker_id;
      const workstation_id = e.workstation_id;
      const event_type = e.event_type;
      const timestamp = e.timestamp;
      const confidence = e.confidence != null ? e.confidence : 1;
      const count = e.count != null ? e.count : 1;
      const source_event_id = e.source_event_id || null;

      if (!timestamp || !worker_id || !workstation_id || !event_type) {
        results.invalid++;
        results.errors.push({ event: e, reason: 'Missing required fields' });
        continue;
      }

      if (source_event_id) {
        try {
          insertOrIgnore.run(source_event_id);
          const info = db.prepare('SELECT changes() as c').get();
          if (info.c === 0) {
            results.duplicate++;
            continue;
          }
        } catch (err) {
          results.duplicate++;
          continue;
        }
      }

      try {
        insert.run(timestamp, worker_id, workstation_id, event_type, confidence, count, source_event_id);
        results.accepted++;
      } catch (err) {
        results.invalid++;
        results.errors.push({ event: e, reason: err.message });
      }
    }
  });

  try {
    run();
    res.status(201).json(results);
  } catch (err) {
    res.status(500).json({ error: err.message, results });
  }
});

/**
 * GET /api/metrics
 * Query params: type=factory|worker|workstation, worker_id=W1, station_id=S1, start_time=ISO, end_time=ISO
 */
router.get('/metrics', (req, res) => {
  const db = getDb();
  const type = (req.query.type || 'factory').toLowerCase();
  const workerId = req.query.worker_id;
  const stationId = req.query.station_id;
  const startTime = req.query.start_time || null;
  const endTime = req.query.end_time || null;

  try {
    if (type === 'factory') {
      const data = metrics.computeFactoryMetrics(db, startTime, endTime);
      return res.json(data);
    }
    if (type === 'worker') {
      const workers = db.prepare('SELECT worker_id, name FROM workers').all();
      const list = workerId
        ? workers.filter((w) => w.worker_id === workerId)
        : workers;
      const result = list.map((w) => ({
        worker_id: w.worker_id,
        name: w.name,
        ...metrics.computeWorkerMetrics(db, w.worker_id, startTime, endTime),
      }));
      return res.json(workerId ? result[0] || null : result);
    }
    if (type === 'workstation') {
      const stations = db.prepare('SELECT station_id, name FROM workstations').all();
      const list = stationId
        ? stations.filter((s) => s.station_id === stationId)
        : stations;
      const result = list.map((s) => ({
        station_id: s.station_id,
        name: s.name,
        ...metrics.computeWorkstationMetrics(db, s.station_id, startTime, endTime),
      }));
      return res.json(stationId ? result[0] || null : result);
    }
    res.status(400).json({ error: 'Invalid type. Use factory, worker, or workstation.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
