import type { DatabaseSync as SQLiteConnection } from 'node:sqlite';
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const version = 2;
const tables = [
  'Profile',
  'Folder',
  'Video',
  'Playlist',
  'PlaylistVideo',
  'Favorite',
  'WatchHistory',
  'Tag',
  'VideoTag',
  'SearchHistory',
  'Settings',
  'StudySource',
  'StudyOverride',
];
const owned = ['Video', 'Tag', 'Playlist', 'Favorite', 'WatchHistory'];
const columns = (db: SQLiteConnection, table: string) =>
  db
    .prepare(`PRAGMA table_info("${table}")`)
    .all()
    .map((row) => String(row.name));
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

function verify(db: SQLiteConnection) {
  if (
    db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
    db.prepare('PRAGMA foreign_key_check').get()
  )
    throw new Error('Database integrity check failed');
}

export function snapshot(source: string, destination: string) {
  if (existsSync(destination)) throw new Error('Choose an unused backup filename');
  mkdirSync(dirname(destination), { recursive: true });
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    db.prepare('VACUUM INTO ?').run(destination);
    const copy = new DatabaseSync(destination, { readOnly: true });
    try {
      verify(copy);
    } finally {
      copy.close();
    }
  } finally {
    db.close();
  }
}

export function backupBeforeChange(file: string) {
  const target = join(dirname(file), 'backups', `library-${Date.now()}-${randomUUID()}.db`);
  snapshot(file, target);
  return target;
}

// Import the two original, single-user schemas without discarding their original tables.
function importLegacy(db: SQLiteConnection, sql: string) {
  const legacy = tables.filter((t) => columns(db, t).length > 0);
  if (
    legacy.length !== 8 ||
    !legacy.includes('Video') ||
    columns(db, 'Video').includes('profileId')
  ) {
    throw new Error('Unrecognized legacy schema');
  }
  for (const table of legacy) db.exec(`ALTER TABLE "${table}" RENAME TO "legacy_${table}"`);
  db.exec(sql);
  const id = randomUUID();
  const add = db.prepare(
    'INSERT INTO Profile(id,name,avatar,isDefault,updatedAt) VALUES(?,?,?,?,CURRENT_TIMESTAMP)'
  );
  add.run(id, 'Study', '📚', 1);
  add.run(randomUUID(), 'Entertainment', '🎬', 0);
  for (const table of legacy) {
    const fields = columns(db, 'legacy_' + table)
      .filter((c) => columns(db, table).includes(c))
      .map(quote);
    const values = [...fields];
    if (owned.includes(table)) {
      fields.push('profileId');
      values.push(`'${id}'`);
    }
    if (['Favorite', 'WatchHistory'].includes(table)) {
      fields.push('id');
      values.push('lower(hex(randomblob(16)))');
    }
    db.exec(`INSERT INTO "${table}" (${fields}) SELECT ${values} FROM "legacy_${table}"`);
  }
  db.exec(
    'UPDATE WatchHistory SET duration=COALESCE((SELECT duration FROM Video WHERE Video.id=WatchHistory.videoId),0)'
  );
  db.exec(
    'UPDATE WatchHistory SET watchPercentage=min(100,100*lastPosition/duration) WHERE duration>0'
  );
}

export function initializeStorage(file: string, schemaPath: string) {
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA trusted_schema=OFF');
    const current = Number(db.prepare('PRAGMA user_version').get()?.user_version);
    if (current > version) throw new Error('This library requires a newer version of LocalFlix');
    if (current === version) return;
    const schema = readFileSync(schemaPath, 'utf8');
    const existing = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .get();
    if (existing) backupBeforeChange(file);
    db.exec('BEGIN IMMEDIATE');
    try {
      if (!existing) db.exec(schema);
      else if (!columns(db, 'Profile').length) importLegacy(db, schema);
      else {
        if (!columns(db, 'Video').includes('profileId'))
          throw new Error('Unsupported profile schema');
        // Only trusted, generated DDL is used. A missing mandatory key must abort the upgrade.
        for (const statement of schema
          .split(';')
          .map((s) => s.replace(/^--.*$/gm, '').trim())
          .filter(Boolean)) {
          const name = statement.match(/^CREATE TABLE "(\w+)"/)?.[1];
          if (!name) {
            db.exec(
              statement.replace('CREATE UNIQUE INDEX ', 'CREATE UNIQUE INDEX IF NOT EXISTS ')
            );
            continue;
          }
          const present = columns(db, name);
          if (!present.length) {
            db.exec(statement);
            continue;
          }
          for (const [, field, definition] of statement.matchAll(/^\s+"(\w+)" ([^,\n]+)/gm)) {
            if (present.includes(field)) continue;
            if (
              /PRIMARY KEY|CURRENT_TIMESTAMP/.test(definition) ||
              (/NOT NULL/.test(definition) && !/DEFAULT/.test(definition))
            ) {
              throw new Error(`Unsupported schema for ${name}.${field}`);
            }
            db.exec(`ALTER TABLE "${name}" ADD COLUMN "${field}" ${definition}`);
          }
        }
      }
      verify(db);
      db.exec(`PRAGMA user_version=${version}; COMMIT`);
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } finally {
    db.close();
  }
}

// Copy only known application tables, never SQL, triggers or executable schema from a backup.
export function restoreStorage(file: string, source: string, schema: string) {
  const stage = join(dirname(file), 'backups', `restore-${randomUUID()}.db`);
  snapshot(source, stage);
  try {
    const input = new DatabaseSync(stage, { readOnly: true });
    try {
      if (!columns(input, 'Video').length || !columns(input, 'Settings').length)
        throw new Error('Invalid LocalFlix backup');
    } finally {
      input.close();
    }
    initializeStorage(stage, schema);
  } catch (error) {
    try {
      if (existsSync(stage)) unlinkSync(stage);
    } catch {
      // Ignore cleanup failures on staged copy
    }
    throw error;
  }
  backupBeforeChange(file);
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON');
    db.prepare('ATTACH DATABASE ? AS incoming').run(stage);
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const table of [...tables].reverse()) db.exec(`DELETE FROM main."${table}"`);
      for (const table of tables) {
        const fields = columns(db, table).map(quote).join(',');
        db.exec(
          `INSERT INTO main."${table}" (${fields}) SELECT ${fields} FROM incoming."${table}"`
        );
      }
      verify(db);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } finally {
    db.close();
  }
}
