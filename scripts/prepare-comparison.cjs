'use strict';
// Point this only at verified, closed test copies. Keep every session outside the package.
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { prepare } = require('./preview-study-sequence.cjs');
const dir = process.env.LOCALFLIX_RELEASE_DIR
  ? path.resolve(require('./release-path.cjs'))
  : path.resolve(__dirname, '../release/Study-Comparison-Preview');
const exe = path.join(dir, 'win-unpacked', 'LocalFlix.exe');
const [, , withReports, original, manual] = process.argv;
assert(withReports && original, 'Pass a copy with reports and a clean copy.');
const create = (src) => {
  const { root } = prepare(src, exe);
  const session = path.basename(root);
  assert(/^LocalFlix-Sequence-[\w-]+$/.test(session));
  return session;
};
const saved = create(withReports),
  clean = create(original),
  recovery = manual ? create(manual) : undefined;
const launcher = path.join(dir, 'Preview.bat');
fs.writeFileSync(
  launcher,
  [
    '@echo off',
    'setlocal',
    'cd /d "%~dp0"',
    'set "ELECTRON_RUN_AS_NODE="',
    'echo LocalFlix - Study course comparison preview',
    'echo 1. Open the session with saved reports',
    'echo 2. Open the separate session for trying imports',
    ...(recovery
      ? [
          'echo 3. Review previous manual assignments on a separate copy',
          'echo 4. Exit',
          'choice /c 1234 /n /m "Select a session: "',
          'if errorlevel 4 exit /b',
          'if errorlevel 3 (set "session=' +
            recovery +
            '") else if errorlevel 2 (set "session=' +
            clean +
            '") else (set "session=' +
            saved +
            '")',
        ]
      : [
          'echo 3. Exit',
          'choice /c 123 /n /m "Select a session: "',
          'if errorlevel 3 exit /b',
          'if errorlevel 2 (set "session=' + clean + '") else (set "session=' + saved + '")',
        ]),
    'if not exist "%TEMP%\\%session%\\Data\\database.db" (',
    '  echo This temporary session is no longer available.',
    '  pause',
    '  exit /b 1',
    ')',
    'start "" "%~dp0win-unpacked\\LocalFlix.exe" "--user-data-dir=%TEMP%\\%session%\\Data"',
    '',
  ].join('\r\n'),
  { flag: 'wx' }
);
console.log('Isolated launcher', launcher);
