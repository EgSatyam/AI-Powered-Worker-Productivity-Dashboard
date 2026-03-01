const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'db', 'productivity.db');
const schemaPath = path.join(__dirname, '..', 'db', 'schema.sql');

const db = new Database(DB_PATH);
const schema = fs.readFileSync(schemaPath, 'utf8');
db.exec(schema);
db.close();
console.log('Database initialized at', DB_PATH);
