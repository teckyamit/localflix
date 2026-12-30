'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const assert = require('node:assert/strict');
const exe = path.resolve(__dirname, '../release/Study-Sequence-Preview/win-unpacked/LocalFlix.exe');

// Never open the original in SQLite. Refuse a changing source or a pending journal.
function copyLibrary(src, dest) {
  const checksum = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const stable = () => {
    assert(
      !['-wal', '-shm', '-journal'].some((s) => fs.existsSync(src + s)),
      'Quit LocalFlix from its tray before copying. Leave all database files intact.'
    );
    return checksum(src);
  };
  const digest = stable();
  fs.copyFileSync(src, dest, fs.constants.COPYFILE_EXCL);
  assert(
    digest === checksum(dest) && stable() === digest,
    'Library changed during copy. Quit LocalFlix and retry.'
  );
  const db = new DatabaseSync(dest, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
    assert(
      [2, 3].includes(db.prepare('PRAGMA user_version').get().user_version),
      'Incompatible database version'
    );
    return db.prepare('SELECT COUNT(*) n FROM Video').get().n;
  } finally {
    db.close();
  }
}
function prepare(src, executable = exe) {
  assert(fs.existsSync(executable), 'Build the Study sequence preview first.');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-Sequence-')),
    data = path.join(root, 'Data');
  fs.mkdirSync(data);
  if (src)
    console.log('Verified copied registrations', copyLibrary(src, path.join(data, 'database.db')));
  const launcher = path.join(root, 'Reopen.bat');
  fs.writeFileSync(
    launcher,
    '@echo off\r\ncd /d "%~dp0"\r\nset "ELECTRON_RUN_AS_NODE="\r\nstart "" "' +
      executable.replaceAll('%', '%%') +
      '" "--user-data-dir=%~dp0Data"\r\n',
    { flag: 'wx' }
  );
  console.log('To resume the same isolated preview, open', launcher);
  return { root, data, launcher };
}
module.exports = { prepare, copyLibrary };
if (require.main === module) {
  const { root, data } = prepare(
    process.argv.includes('--library')
      ? path.join(process.env.APPDATA, 'LocalFlix', 'database.db')
      : undefined
  );
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  spawn(exe, ['--user-data-dir=' + data], {
    cwd: root,
    env,
    detached: true,
    stdio: 'ignore',
  }).unref();
}
