// Safe isolated preview launcher for LocalFlix Phase 3A.2.2 Global Collapsible Sidebar.
// Never touches live %APPDATA%\LocalFlix\database.db, recovery backups, or prior releases.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const crypto = require('node:crypto');

const reopenIdx = process.argv.findIndex((a) => a.startsWith('--reopen='));
const mode = process.argv.includes('--mode=library') ? 'library' : 'clean';
const exe = path.resolve(
  __dirname,
  '../release/phase3a-global-sidebar-preview/win-unpacked/LocalFlix.exe'
);

if (!fs.existsSync(exe)) {
  console.error('LocalFlix Global Sidebar preview executable not found at:\n  ' + exe);
  console.error('Build release/phase3a-global-sidebar-preview first before running this launcher.');
  process.exit(1);
}

let previewRoot;
let userDataDir;

if (reopenIdx >= 0) {
  userDataDir = path.resolve(process.argv[reopenIdx].slice('--reopen='.length));
  if (!fs.existsSync(userDataDir)) {
    console.error('Saved preview userData directory not found:\n  ' + userDataDir);
    process.exit(1);
  }
  previewRoot = path.dirname(userDataDir);
  console.log('Reopening existing isolated preview session');
} else {
  previewRoot = path.join(os.tmpdir(), `LocalFlix-Sidebar-Preview-${mode}-${Date.now()}`);
  userDataDir = path.join(previewRoot, 'userData');
  fs.mkdirSync(userDataDir, { recursive: true });

  if (mode === 'library') {
    const candidate = process.env.LOCALFLIX_BASELINE_DB || '';
    if (!fs.existsSync(candidate)) {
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

  const reopenBat = path.join(previewRoot, 'Reopen.bat');
  const scriptPath = path.resolve(__filename);
  const batBody = [
    '@echo off',
    'setlocal',
    `node "${scriptPath}" --reopen="${userDataDir}"`,
    'pause',
    '',
  ].join('\r\n');
  fs.writeFileSync(reopenBat, batBody, 'utf8');
  console.log('Reopen helper written to:', reopenBat);
}

console.log('Launching LocalFlix Phase 3A.2.2 Global Collapsible Sidebar Preview');
console.log('  Mode:     ', reopenIdx >= 0 ? 'reopen' : mode);
console.log('  Exe:      ', exe);
console.log('  UserData: ', userDataDir);
console.log('  Live AppData, recovery backups, and prior releases are untouched.');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = cp.spawn(exe, [`--user-data-dir=${userDataDir}`], {
  cwd: previewRoot,
  env,
  detached: true,
  stdio: 'ignore',
});
child.unref();
