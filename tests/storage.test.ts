import { describe, it, expect } from 'vitest';
import type { DatabaseSync as SQLiteConnection } from 'node:sqlite';
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { initializeStorage, restoreStorage, snapshot } from '../src/main/storage';

const schema = path.resolve('prisma/runtime.sql');
const file = () =>
  path.join(mkdtempSync(path.join(os.tmpdir(), 'LocalFlix परीक्षण ')), 'database.db');
function seed(db: SQLiteConnection) {
  db.exec(`INSERT INTO Profile(id,name,updatedAt) VALUES ('a','Ada',CURRENT_TIMESTAMP);
    INSERT INTO Video(id,profileId,title,filePath,duration) VALUES ('v','a','Lecture 2','fixture.mp4',900);
    INSERT INTO WatchHistory(id,profileId,videoId,lastPosition) VALUES ('h','a','v',120);
    INSERT INTO Playlist(id,profileId,name,updatedAt) VALUES ('p','a','Course',CURRENT_TIMESTAMP);
    INSERT INTO PlaylistVideo VALUES ('p','v',0);
    INSERT INTO Settings(volume,updatedAt) VALUES (0.4,CURRENT_TIMESTAMP);`);
}
function check(name: string) {
  const db = new DatabaseSync(name, { readOnly: true });
  try {
    expect(db.prepare('SELECT name FROM Profile').get()?.name).toBe('Ada');
    expect(db.prepare('SELECT lastPosition FROM WatchHistory').get()?.lastPosition).toBe(120);
    expect(db.prepare('SELECT videoId FROM PlaylistVideo').get()?.videoId).toBe('v');
    expect(db.prepare('SELECT volume FROM Settings').get()?.volume).toBe(0.4);
  } finally {
    db.close();
  }
}

describe('SQLite release upgrades', () => {
  it('upgrades v2 only after backing up the original schema and relationships', () => {
    const f = file(),
      db = new DatabaseSync(f);
    db.exec(
      readFileSync(schema, 'utf8').replace(/\s*"courseState" TEXT,/, '') +
        '\nPRAGMA user_version=2;'
    );
    seed(db);
    db.close();
    initializeStorage(f, schema);
    const dir = path.join(path.dirname(f), 'backups'),
      original = path.join(dir, readdirSync(dir)[0]);
    for (const name of [original, f]) {
      check(name);
      const copy = new DatabaseSync(name, { readOnly: true });
      expect(copy.prepare('PRAGMA user_version').get()?.user_version).toBe(
        name === original ? 2 : 3
      );
      expect(
        copy
          .prepare('PRAGMA table_info(Playlist)')
          .all()
          .some((r) => r.name === 'courseState')
      ).toBe(name === f);
      copy.close();
    }
  });
  it('creates empty schema, reopens and preserves profile, playlist, preferences and history', () => {
    const f = file();
    initializeStorage(f, schema);
    const db = new DatabaseSync(f);
    seed(db);
    db.close();
    initializeStorage(f, schema);
    check(f);
  });
  it('takes a consistent WAL snapshot and restores from it', () => {
    const f = file(),
      copy = file();
    initializeStorage(f, schema);
    const db = new DatabaseSync(f);
    db.exec('PRAGMA journal_mode=WAL');
    seed(db);
    snapshot(f, copy);
    check(copy);
    db.exec("UPDATE Profile SET name='New'");
    db.close();
    restoreStorage(f, copy, schema);
    check(f);
    expect(() => snapshot(f, copy)).toThrow();
  });
  it('upgrades a prior profile schema and verifies the backup independently', () => {
    const f = file(),
      db = new DatabaseSync(f);
    db.exec(
      readFileSync(schema, 'utf8')
        .replace('    "preferences" TEXT,', '')
        .replace('    "fps" REAL,', '')
    );
    seed(db);
    db.close();
    initializeStorage(f, schema);
    check(f);
    const backups = path.join(path.dirname(f), 'backups');
    check(path.join(backups, readdirSync(backups)[0]));
  });
  it.each([1, 2])('imports original migration %i, retaining keys, order and history', (count) => {
    const f = file(),
      db = new DatabaseSync(f);
    for (const name of readdirSync('prisma/migrations')
      .filter((n) => n.startsWith('20'))
      .sort()
      .slice(0, count)) {
      db.exec(readFileSync('prisma/migrations/' + name + '/migration.sql', 'utf8'));
    }
    db.exec(`INSERT INTO Video(id,title,filePath,folder,size,duration,updatedAt) VALUES('v','Film','x.mp4','x',40,600,CURRENT_TIMESTAMP);
    INSERT INTO Playlist(id,name,updatedAt) VALUES('p','Saved',CURRENT_TIMESTAMP);
    INSERT INTO PlaylistVideo VALUES('p','v',3);
    INSERT INTO Favorite(videoId) VALUES('v');
    INSERT INTO WatchHistory(videoId,lastPosition) VALUES('v',130);`);
    db.close();
    initializeStorage(f, schema);
    initializeStorage(f, schema);
    const test = new DatabaseSync(f);
    expect(
      test
        .prepare(
          'SELECT lastPosition FROM WatchHistory JOIN Video ON WatchHistory.profileId=Video.profileId'
        )
        .get()?.lastPosition
    ).toBe(130);
    expect(test.prepare('SELECT "order" FROM PlaylistVideo').get()?.order).toBe(3);
    expect(test.prepare('SELECT videoId FROM Favorite').get()?.videoId).toBe('v');
    test.close();
  });
  it('rejects newer databases', () => {
    const f = file(),
      db = new DatabaseSync(f);
    db.exec('PRAGMA user_version=9');
    db.close();
    expect(() => initializeStorage(f, schema)).toThrow(/newer/);
  });
  it('rolls back failed initialization and allows retry', () => {
    const f = file();
    expect(() => initializeStorage(f, 'package.json')).toThrow();
    initializeStorage(f, schema);
    const db = new DatabaseSync(f);
    expect(db.prepare('PRAGMA user_version').get()?.user_version).toBe(3);
    db.close();
  });
  it('rejects a non-library restore without overwriting the existing library', () => {
    const f = file(),
      other = file();
    initializeStorage(f, schema);
    const db = new DatabaseSync(f);
    seed(db);
    db.close();
    const input = new DatabaseSync(other);
    input.exec('CREATE TABLE demo(id)');
    input.close();
    expect(() => restoreStorage(f, other, schema)).toThrow();
    check(f);
  });
});

describe('disposable storage fault recovery', () => {
  it('leaves corrupt input intact and reports an inaccessible directory', () => {
    const f = file();
    const damaged = Buffer.from('corrupt SQLite test payload'.repeat(128));
    writeFileSync(f, damaged);
    expect(() => initializeStorage(f, schema)).toThrow();
    expect(readFileSync(f)).toEqual(damaged);
    expect(() => initializeStorage(path.join(f, 'invalid.db'), schema)).toThrow();
    expect(readFileSync(f)).toEqual(damaged);
  });

  it('does not replace a locked database and reopens after the lock clears', () => {
    const f = file();
    initializeStorage(f, schema);
    const db = new DatabaseSync(f);
    try {
      seed(db);
      db.exec('PRAGMA journal_mode=DELETE; BEGIN EXCLUSIVE');
      expect(() => initializeStorage(f, schema)).toThrow(/locked|busy/i);
    } finally {
      db.exec('ROLLBACK');
      db.close();
    }
    initializeStorage(f, schema);
    check(f);
  }, 20000);

  it('keeps committed progress on simulated SQLite page exhaustion', () => {
    const f = file();
    initializeStorage(f, schema);
    const db = new DatabaseSync(f);
    try {
      seed(db);
      const pages = db.prepare('PRAGMA page_count').get()?.page_count;
      db.exec('PRAGMA max_page_count=' + pages);
      expect(() => db.exec("UPDATE Video SET title = zeroblob(4194304) WHERE id='v'")).toThrow(/full/i);
    } finally {
      db.close();
    }
    check(f);
  });

  it('recovers a transaction after a disposable writer exits before commit', () => {
    const f = file();
    initializeStorage(f,schema);
    const db = new DatabaseSync(f);
    seed(db);
    db.close();
    const child = spawnSync(process.execPath, ['-e', `
      const {DatabaseSync} = require('node:sqlite');
      const db = new DatabaseSync(process.argv[1]);
      db.exec("PRAGMA journal_mode=DELETE; PRAGMA cache_size=1; BEGIN IMMEDIATE; UPDATE WatchHistory SET lastPosition=555; UPDATE Video SET title=zeroblob(1000000)");
      process.exit(72);
    `, f],{windowsHide:true,timeout:15000});
    expect(child.status).toBe(72);
    initializeStorage(f,schema);
    check(f);
  }, 25000);
});
