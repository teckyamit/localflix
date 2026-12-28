'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn } = require('node:child_process');
const { candidate } = require('./reconciliation.cjs');
const assert = require('node:assert/strict');
const accepted = process.env.LOCALFLIX_BASELINE_DB || '';
function copyAccepted(user) {
  fs.mkdirSync(user, { recursive: true });
  return candidate(accepted, path.join(user, 'database.db'));
}
module.exports = { accepted, copyAccepted };
if (require.main === module) {
  const exe = path.resolve(
    __dirname,
    process.argv.includes('--hotfix')
      ? '../release/phase3a-study-playlists-hotfix/win-unpacked/LocalFlix.exe'
      : '../release/phase3a-study-playlists-preview/win-unpacked/LocalFlix.exe'
  );
  assert(fs.statSync(exe).isFile());
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-Study-'));
  const user = path.join(root, 'Data');
  fs.mkdirSync(user);
  if (process.argv.includes('--library'))
    console.log('Copied registrations', copyAccepted(user).Video.size);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const launcher = path.join(root, 'Reopen.bat');
  fs.writeFileSync(
    launcher,
    '@echo off\r\ncd /d "%~dp0"\r\nstart "" "' +
      exe.replaceAll('%', '%%') +
      '" "--user-data-dir=%~dp0Data"\r\n'
  );
  console.log('After exiting this preview, resume its same isolated data with', launcher);
  spawn(exe, ['--user-data-dir=' + user], {
    cwd: root,
    env,
    detached: true,
    stdio: 'ignore',
  }).unref();
}
