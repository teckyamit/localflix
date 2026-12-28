// Safe isolated preview launcher for LocalFlix 1.2.0-RC1.
// Strictly isolates userData under %TEMP%\LocalFlix-RC1-Preview-*\ and never touches live AppData.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const crypto = require('node:crypto');

const PREVIEW_PREFIX = 'LocalFlix-RC1-Preview-';
const exe = path.resolve(
  __dirname,
  '../release/LocalFlix-1.2.0-RC1/win-unpacked/LocalFlix.exe'
);

function isSafeResumeDir(candidatePath) {
  if (!candidatePath || typeof candidatePath !== 'string') return false;
  const resolved = path.resolve(candidatePath);
  const tempRoot = path.resolve(os.tmpdir()).toLowerCase();
  const appDataRoot = path.resolve(process.env.APPDATA || '').toLowerCase();
  const localAppDataRoot = path.resolve(process.env.LOCALAPPDATA || '').toLowerCase();
  const lower = resolved.toLowerCase();
  if (appDataRoot && lower.startsWith(appDataRoot)) return false;
  if (localAppDataRoot && lower.startsWith(path.join(localAppDataRoot, 'localflix-recovery').toLowerCase())) {
    return false;
  }
  if (!lower.startsWith(tempRoot + path.sep)) return false;
  const rel = resolved.slice(tempRoot.length + 1);
  const firstSegment = rel.split(path.sep)[0] || '';
  return firstSegment.startsWith(PREVIEW_PREFIX);
}

function listPreviousSessions() {
  const tempDir = os.tmpdir();
  try {
    return fs
      .readdirSync(tempDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.startsWith(PREVIEW_PREFIX))
      .map((d) => {
        const root = path.join(tempDir, d.name);
        const userData = path.join(root, 'userData');
        const stat = fs.statSync(root);
        return { name: d.name, root, userData, mtimeMs: stat.mtimeMs };
      })
      .filter((entry) => fs.existsSync(entry.userData) && isSafeResumeDir(entry.userData))
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
  } catch {
    return [];
  }
}

if (require.main === module) {
  if (!fs.existsSync(exe)) {
    console.error('LocalFlix 1.2.0-RC1 executable not found at:\n  ' + exe);
    console.error('Build release/LocalFlix-1.2.0-RC1 first before running this launcher.');
    process.exit(1);
  }

  const reopenArg = process.argv.find((a) => a.startsWith('--reopen='));
  const mode = process.argv.includes('--mode=resume')
    ? 'resume'
    : process.argv.includes('--mode=library')
      ? 'library'
      : 'clean';

  let previewRoot;
  let userDataDir;

  if (reopenArg) {
    const requested = path.resolve(reopenArg.slice('--reopen='.length));
    if (!isSafeResumeDir(requested) || !fs.existsSync(requested)) {
      console.error('Refusing to open unsafe or missing preview directory:\n  ' + requested);
      process.exit(1);
    }
    userDataDir = requested;
    previewRoot = path.dirname(userDataDir);
  } else if (mode === 'resume') {
    const sessions = listPreviousSessions();
    if (sessions.length === 0) {
      console.error('No previous isolated LocalFlix 1.2.0-RC1 preview session found under %TEMP%.');
      console.error('Run Option 1 (Clean) or Option 2 (Existing library preview) first.');
      process.exit(1);
    }
    previewRoot = sessions[0].root;
    userDataDir = sessions[0].userData;
    console.log('Resuming most recent isolated preview session:', sessions[0].name);
  } else {
    previewRoot = path.join(os.tmpdir(), `${PREVIEW_PREFIX}${mode}-${Date.now()}`);
    userDataDir = path.join(previewRoot, 'userData');
    fs.mkdirSync(userDataDir, { recursive: true });

    if (mode === 'library') {
      const candidate = process.env.LOCALFLIX_BASELINE_DB || '';
      if (!fs.existsSync(candidate)) {
        console.error('Accepted baseline candidate.db not found at:\n  ' + candidate);
        console.error('Run Option 1 (Clean preview) instead.');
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
      console.log('Created verified disposable copy of accepted baseline database.');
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

  console.log('Launching LocalFlix 1.2.0-RC1 Isolated Preview');
  console.log('  Mode:     ', reopenArg ? 'reopen' : mode);
  console.log('  Exe:      ', exe);
  console.log('  UserData: ', userDataDir);
  console.log('  Live AppData, recovery backups, and prior releases remain untouched.');

  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;

  const child = cp.spawn(exe, [`--user-data-dir=${userDataDir}`], {
    cwd: previewRoot,
    env,
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
}

module.exports = { isSafeResumeDir, listPreviousSessions, PREVIEW_PREFIX };
