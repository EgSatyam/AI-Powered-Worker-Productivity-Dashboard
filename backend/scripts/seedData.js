const path = require('path');
const Database = require('better-sqlite3');
const { runSeed } = require('./seedLogic');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'db', 'productivity.db');
const db = new Database(DB_PATH);
const result = runSeed(db);
db.close();
console.log('Seeded', result.workers, 'workers,', result.workstations, 'workstations,', result.events, 'events.');
