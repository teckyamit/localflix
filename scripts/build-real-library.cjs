'use strict';
// Offline, unpacked-only preview. Preserve every previous output and all personal data.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const project = path.resolve(__dirname, '..');
const work = path.join(project, '.vite'),
  out = path.join(project, 'out', 'Real-Library');
fs.mkdirSync(work, { recursive: true });
fs.mkdirSync(out, { recursive: true });
const dir = fs.mkdtempSync(path.join(work, 'RealBuild-'));
const dest = fs.mkdtempSync(path.join(out, 'Build-'));
for (const file of [
  'src',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'tailwind.config.js',
  'postcss.config.js',
  'index.html',
  'LICENSE',
  'prisma/schema.prisma',
  'prisma/runtime.sql',
  'prisma/migrations',
  'build/icon.png',
  'build/icon.ico',
  'scripts/after-pack.cjs',
  'scripts/notices.cjs',
  'scripts/portable-paths.cjs',
  'scripts/windows.cjs',
  'scripts/release-path.cjs',
]) {
  fs.cpSync(path.join(project, file), path.join(dir, file), {
    recursive: true,
    errorOnExist: true,
    force: false,
  });
}
fs.symlinkSync(path.join(project, 'node_modules'), path.join(dir, 'node_modules'), 'junction');
const npm = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
execFileSync(process.execPath, [npm, 'run', 'build:unpacked'], {
  cwd: dir,
  stdio: 'inherit',
  windowsHide: true,
  env: {
    ...process.env,
    npm_config_offline: 'true',
    CHECKPOINT_DISABLE: '1',
    PRISMA_GENERATE_SKIP_AUTOINSTALL: 'true',
    LOCALFLIX_REAL_PREVIEW_BUILD: '1',
    LOCALFLIX_RELEASE_DIR: dest,
  },
});
const binary = path.join(dest, 'win-unpacked', 'LocalFlix.exe');
const archive = path.join(dest, 'win-unpacked', 'resources', 'app.asar');
const main = require('@electron/asar').extractFile(archive, 'dist-electron/main.js').toString();
assert(
  main.includes('Real library preview requires its isolated launcher.') &&
    main.includes('This action is disabled in the real library preview.')
);
const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const pointer = path.join(out, 'current.json'),
  temp = path.join(out, path.basename(dest) + '.tmp');
fs.writeFileSync(
  temp,
  JSON.stringify({ name: path.basename(dest), exe: hash(binary), asar: hash(archive) }),
  { flag: 'wx' }
);
fs.renameSync(temp, pointer);
console.log('Checked isolated real library preview', dest);
