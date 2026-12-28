// Offline comparison. Never attach or write to an input database.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function standalone(file) {
  assert(fs.lstatSync(file).isFile());
  assert(
    !fs
      .readdirSync(path.dirname(file))
      .some((n) => n.toLowerCase().startsWith(path.basename(file).toLowerCase() + '-')),
    'Use an offline snapshot without sidecars'
  );
}
function inspect(file) {
  standalone(file);
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN');
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    const tables = {};
    for (const { name } of db
      .prepare(
        "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all()) {
      assert(/^[A-Za-z_]+$/.test(name));
      const keys = db
        .prepare('PRAGMA table_info("' + name + '")')
        .all()
        .filter((c) => c.pk)
        .sort((a, b) => a.pk - b.pk)
        .map((c) => c.name);
      assert(keys.length);
      const query = db.prepare('SELECT * FROM "' + name + '"');
      query.setReadBigInts(true);
      tables[name] = new Map(
        query.all().map((row) => {
          const data = Object.fromEntries(
            Object.entries(row).map(([k, v]) => [k, typeof v === 'bigint' ? v.toString() : v])
          );
          return [JSON.stringify(keys.map((k) => data[k])), data];
        })
      );
    }
    return tables;
  } finally {
    db.close();
  }
}
function compare(before, after) {
  assert.deepEqual(Object.keys(after), Object.keys(before));
  const changes = {};
  for (const [name, old] of Object.entries(before)) {
    const current = after[name],
      removed = [],
      added = [],
      changed = [];
    for (const [key, row] of old) {
      const next = current.get(key);
      if (!next) removed.push(row);
      else {
        const fields = Object.keys(row).filter((k) => row[k] !== next[k]);
        if (fields.length) changed.push({ key, fields, before: row, after: next });
      }
    }
    for (const [key, row] of current) if (!old.has(key)) added.push(row);
    changes[name] = { before: old.size, after: current.size, removed, added, changed };
  }
  return changes;
}
function candidate(newest, output) {
  // Missing rows may represent intentional removals. Stage an exact, verified
  // copy and leave all restoration decisions in the separate review manifest.
  standalone(newest);
  const initial = hash(newest);
  fs.copyFileSync(newest, output, fs.constants.COPYFILE_EXCL);
  standalone(newest);
  assert.equal(hash(newest), initial);
  assert.equal(hash(output), initial);
  return inspect(output);
}
module.exports = { inspect, compare, candidate, hash };
