const path = require('path');
const fs = require('fs');

const workers = [
  { worker_id: 'W1', name: 'Alice Chen' },
  { worker_id: 'W2', name: 'Bob Martinez' },
  { worker_id: 'W3', name: 'Carol Johnson' },
  { worker_id: 'W4', name: 'David Kim' },
  { worker_id: 'W5', name: 'Eva Rodriguez' },
  { worker_id: 'W6', name: 'Frank Williams' },
];

const workstations = [
  { station_id: 'S1', name: 'Assembly A' },
  { station_id: 'S2', name: 'Assembly B' },
  { station_id: 'S3', name: 'Quality Check' },
  { station_id: 'S4', name: 'Packaging' },
  { station_id: 'S5', name: 'Welding' },
  { station_id: 'S6', name: 'CNC Machining' },
];

function runSeed(db) {
  const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schema);

  const insertWorker = db.prepare('INSERT OR REPLACE INTO workers (worker_id, name) VALUES (?, ?)');
  const insertStation = db.prepare('INSERT OR REPLACE INTO workstations (station_id, name) VALUES (?, ?)');
  const insertEvent = db.prepare(
    'INSERT INTO events (timestamp, worker_id, workstation_id, event_type, confidence, count) VALUES (?, ?, ?, ?, ?, ?)'
  );

  workers.forEach((w) => insertWorker.run(w.worker_id, w.name));
  workstations.forEach((s) => insertStation.run(s.station_id, s.name));

  const baseDate = '2026-01-15';
  const startHour = 6;
  const endHour = 14;
  const allEvents = [];

  // Weighted distribution: working ~50%, idle ~30%, absent ~5%, product_count ~15%
  const pickType = () => {
    const r = Math.random();
    if (r < 0.5) return 'working';
    if (r < 0.8) return 'idle';
    if (r < 0.85) return 'absent';
    return 'product_count';
  };
  for (let h = startHour; h < endHour; h++) {
    for (let m = 0; m < 60; m += 15) {
      const ts = `${baseDate}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;
      workers.forEach((w, wi) => {
        const station = workstations[wi % workstations.length];
        const eventType = pickType();
        const count = eventType === 'product_count' ? Math.floor(Math.random() * 5) + 1 : 1;
        allEvents.push({
          timestamp: ts,
          worker_id: w.worker_id,
          workstation_id: station.station_id,
          event_type: eventType,
          confidence: 0.85 + Math.random() * 0.14,
          count: eventType === 'product_count' ? count : 1,
        });
      });
    }
  }

  db.prepare('DELETE FROM events').run();
  const insertMany = db.transaction((events) => {
    for (const e of events) {
      insertEvent.run(e.timestamp, e.worker_id, e.workstation_id, e.event_type, e.confidence, e.count ?? 1);
    }
  });
  insertMany(allEvents);

  return { workers: workers.length, workstations: workstations.length, events: allEvents.length };
}

module.exports = { runSeed, workers, workstations };
