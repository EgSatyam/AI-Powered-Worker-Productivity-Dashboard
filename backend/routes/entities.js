const express = require('express');
const { getDb } = require('../db/database');

const router = express.Router();

router.get('/workers', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT worker_id, name FROM workers ORDER BY worker_id').all();
  res.json(rows);
});

router.get('/workstations', (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT station_id, name FROM workstations ORDER BY station_id').all();
  res.json(rows);
});

module.exports = router;
