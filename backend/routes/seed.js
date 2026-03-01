const express = require('express');
const { getDb } = require('../db/database');
const { runSeed } = require('../scripts/seedLogic');

const router = express.Router();

/**
 * POST /api/seed
 * Re-run the seed script to refresh dummy data (workers, workstations, and events).
 * Evaluators can call this to add/refresh data without touching the DB or frontend.
 */
router.post('/', (req, res) => {
  try {
    const db = getDb();
    const result = runSeed(db);
    res.json({ success: true, message: 'Seed data refreshed.', ...result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
