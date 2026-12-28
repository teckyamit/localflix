const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

// Keep these tools independent of DATABASE_URL, Electron userData and the archived dev.db.
function openSandbox({ seed = false } = {}) {
  const file = path.join(__dirname, 'sandbox.db');
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) {
    throw new Error('Sandbox must be an unlinked regular file');
  }
  if (!stat && !seed) throw new Error('Run node prisma/seed.js to create the sandbox first');
  const db = new DatabaseSync(file, { readOnly: !seed });
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON');
    if (seed && !db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table'").get()) {
      db.exec('BEGIN');
      db.exec(fs.readFileSync(path.join(__dirname, 'runtime.sql'), 'utf8'));
      db.exec('COMMIT');
    }
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

module.exports = { openSandbox };
