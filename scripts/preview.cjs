// Manual preview with a fresh userData directory on every invocation.
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const assert = require('node:assert/strict');
const session = require('./qa-session.cjs');

async function preview() {
  const args = process.argv.slice(2);
  const previous = args[0] === '--previous';
  if (previous) args.shift();
  const exe = path.resolve(
    previous ? 'release-archive/v1.0.0-phase1.5-final' : require('./release-path.cjs'),
    'win-unpacked',
    'LocalFlix.exe'
  );
  assert(fs.statSync(exe).isFile());
  if (args.length === 0) await require('./visual-fixtures.cjs')(session);
  else {
    assert(
      args.length === 2 && args[0] === '--library',
      'Expected --library <offline snapshot.db>'
    );
    const file = fs.realpathSync(args[1]);
    assert(
      !fs
        .readdirSync(path.dirname(file))
        .some((n) => n.toLowerCase().startsWith(path.basename(file).toLowerCase() + '-')),
      'Use a closed, standalone backup'
    );
    fs.mkdirSync(session.user);
    const copy = path.join(session.user, 'database.db');
    fs.copyFileSync(file, copy, fs.constants.COPYFILE_EXCL);
    const db = new DatabaseSync(copy, { readOnly: true });
    try {
      db.exec('PRAGMA trusted_schema=off');
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
      console.log('Preview video count', db.prepare('SELECT count(*) AS n FROM Video').get().n);
    } finally {
      db.close();
    }
  }
  console.log('Preview data', session.user);
  spawn(exe, ['--user-data-dir=' + session.user], {
    cwd: session.root,
    stdio: 'ignore',
    detached: true,
  }).unref();
}
preview().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
