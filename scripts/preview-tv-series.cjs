// Safe isolated preview launcher for LocalFlix Phase 3A TV Series preview.
// Never touches live %APPDATA%\LocalFlix\database.db, recovery backups, or stable releases.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const crypto = require('node:crypto');

const mode = process.argv.includes('--mode=library') ? 'library' : 'clean';
const exe = path.resolve(
  __dirname,
  '../release/phase3a-tv-series-preview/win-unpacked/LocalFlix.exe'
);

if (!fs.existsSync(exe)) {
  console.error('LocalFlix TV Series preview executable not found at:\n  ' + exe);
  console.error('Build release/phase3a-tv-series-preview first before running this launcher.');
  process.exit(1);
}

const previewRoot = path.join(os.tmpdir(), `LocalFlix-TVSeries-Preview-${mode}-${Date.now()}`);
const userDataDir = path.join(previewRoot, 'userData');
fs.mkdirSync(userDataDir, { recursive: true });

if (mode === 'library') {
  const candidate = process.env.LOCALFLIX_BASELINE_DB || '';
  if (!candidate || !fs.existsSync(candidate)) {
    console.error('Accepted 639-item candidate.db not found at:\n  ' + candidate);
    console.error('Run with --mode=clean to launch an isolated empty preview instead.');
    process.exit(1);
  }
  const dest = path.join(userDataDir, 'database.db');
  const before = crypto.createHash('sha256').update(fs.readFileSync(candidate)).digest('hex');
  fs.copyFileSync(candidate, dest, fs.constants.COPYFILE_EXCL);
  const after = crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex');
  if (before !== after) {
    console.error('Disposable database copy checksum mismatch. Aborting launch.');
    process.exit(1);
  }
  console.log('Created verified disposable copy of accepted 639-item candidate.db');
}

console.log('Launching LocalFlix Phase 3A TV Series Preview');
console.log('  Mode:     ', mode);
console.log('  Exe:      ', exe);
console.log('  UserData: ', userDataDir);
console.log('  Live AppData, recovery backups, and stable releases are untouched.');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = cp.spawn(exe, [`--user-data-dir=${userDataDir}`], {
  cwd: previewRoot,
  env,
  detached: true,
  stdio: 'ignore',
});
child.unref();
