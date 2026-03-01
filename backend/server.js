const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDb, initSchema } = require('./db/database');
const { runSeed } = require('./scripts/seedLogic');

const eventsRouter = require('./routes/events');
const seedRouter = require('./routes/seed');
const entitiesRouter = require('./routes/entities');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Ensure DB exists and has schema + seed data on first run
try {
  const db = getDb();
  const hasWorkers = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='workers'").get();
  if (!hasWorkers) {
    initSchema(db);
    runSeed(db);
  }
  db.close();
} catch (e) {
  console.warn('DB init warning:', e.message);
}

// API routes (eventsRouter provides POST /api/events and GET /api/metrics)
app.use('/api', eventsRouter);
app.use('/api/seed', seedRouter);
app.use('/api', entitiesRouter);

// Serve frontend in production (when built)
const frontendPath = path.join(__dirname, '..', 'frontend', 'dist');
const fs = require('fs');
if (fs.existsSync(frontendPath)) {
  app.use(express.static(frontendPath));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
    res.sendFile(path.join(frontendPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
