const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const asar = require('@electron/asar');
const builder = require('electron-builder');
const pkg = require('../package.json');
const mode = process.argv[2] || 'all';
const names = [
  `LocalFlix-Setup-${pkg.version}-x64.exe`,
  `LocalFlix-Portable-${pkg.version}-x64.exe`,
];
const RELEASE_DOCS = [
  'RELEASE_NOTES.md',
  'INSTALLATION_GUIDE.md',
  'USER_GUIDE.md',
  'BACKUP_AND_RECOVERY.md',
  'KNOWN_ISSUES.md',
];
const app = 'win-unpacked/LocalFlix.exe';
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const git = (...args) =>
  cp.execFileSync('git', args, { encoding: 'utf8', windowsHide: true }).trim();
const version = (name) => require(name + '/package.json').version;
function executable(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const bytes = Buffer.alloc(4096);
    fs.readSync(fd, bytes, 0, bytes.length, 0);
    const offset = bytes.readUInt32LE(60);
    assert(bytes.toString('ascii', 0, 2) === 'MZ' && bytes.readUInt32LE(offset) === 0x4550, file);
    if (file.endsWith('LocalFlix.exe')) assert.equal(bytes.readUInt16LE(offset + 4), 0x8664);
  } finally {
    fs.closeSync(fd);
  }
  return fs.statSync(file).size;
}
function signature(file) {
  const script =
    'Import-Module "$PSHOME/Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1"; (Get-AuthenticodeSignature -LiteralPath $env:LOCALFLIX_CHECK_FILE).Status.ToString()';
  return cp
    .execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      env: { ...process.env, LOCALFLIX_CHECK_FILE: path.resolve(file) },
      encoding: 'utf8',
      windowsHide: true,
    })
    .trim();
}
function verifyPackage(out) {
  executable(path.join(out, app));
  const resources = path.join(out, 'win-unpacked/resources');
  const archive = path.join(resources, 'app.asar');
  require('./portable-paths.cjs').checkPaths(fs.readFileSync(archive));
  const entries = asar.listPackage(archive).map((p) => p.slice(1).replaceAll('\\', '/'));
  const disk = fs.readdirSync(resources, { recursive: true }).map((p) => p.replaceAll('\\', '/'));
  // Match resources as well as the ASAR, including alternate SQLite extensions
  // and development-only launchers, configs and cache records.
  const privateFiles = /(^|\/)(?:\.env(?:\.|$)|(?:cache|player_data|userData|playwright-report)\/|Preview-LocalFlix-|(?:window-state|compat-probe-cache|search-history)\.json$)|\.(?:db3|sqlite3?)(?:-\w+)?$|\.(?:bat|mp3|wav|webm|m4v|mov|wmv|p12|key)$/i;
  assert.deepEqual([...entries, ...disk].filter(p => privateFiles.test(p)), []);
  for (const [original, bundled] of [
    ['ffmpeg-static/ffmpeg.exe', 'ffmpeg-static/ffmpeg.exe'],
    ['ffprobe-static/bin/win32/x64/ffprobe.exe', 'ffprobe-static/bin/win32/x64/ffprobe.exe'],
    ['.prisma/client/query_engine-windows.dll.node', '.prisma/client/query_engine-windows.dll.node'],
  ]) {
    assert.equal(hash(path.join('node_modules', original)),
      hash(path.join(resources, 'app.asar.unpacked/node_modules', bundled)), 'Mismatched native runtime');
  }
  const forbidden =
    /(^|\/)(\.env(?:\.|$)|\.git\/|screenshots\/|thumbnails\/|release\/|tests\/)|\.(db(?:-\w+)?|sqlite3?|log|map|tmp\d*|mp4|mkv|avi|webm|pem|pfx)$/i;
  assert.deepEqual(
    [...entries, ...disk].filter((p) => forbidden.test(p)),
    []
  );
  for (const file of [
    'dist/index.html',
    'dist-electron/main.js',
    'dist-electron/preload.js',
    'dist-electron/metadata.worker.js',
    'prisma/runtime.sql',
    'prisma/schema.prisma',
    'build/icon.ico',
    'node_modules/.prisma/client/index.js',
    'node_modules/@prisma/client/runtime/library.js',
  ]) {
    assert(entries.includes(file), 'Missing ' + file);
    const body = asar.extractFile(archive, path.normalize(file));
    if (!file.startsWith('node_modules'))
      assert(body.equals(fs.readFileSync(file)), 'Stale ' + file);
    if (file.endsWith('.js'))
      assert(
        !body.toString().includes(JSON.stringify(process.cwd()).slice(1, -1)),
        'Leaked build directory'
      );
  }
  for (const suffix of [
    'ffmpeg.exe',
    'ffprobe.exe',
    'query_engine-windows.dll.node',
    'metadata.worker.js',
    'libvips-42.dll',
  ]) {
    const paths = disk.filter((e) => e.endsWith('/' + suffix));
    assert.equal(paths.length, 1, suffix);
    assert(fs.statSync(path.join(resources, paths[0])).size > 0);
  }
  assert(disk.some((p) => /sharp-win32-x64.*\.node$/.test(p)));
  const exeMeta = JSON.parse(
    cp.execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '(Get-Item -LiteralPath $env:LOCALFLIX_CHECK_FILE).VersionInfo | Select-Object ProductVersion,ProductName,CompanyName | ConvertTo-Json -Compress',
      ],
      {
        encoding: 'utf8',
        windowsHide: true,
        env: { ...process.env, LOCALFLIX_CHECK_FILE: path.resolve(out, app) },
      }
    )
  );
  assert.equal(exeMeta.ProductName, 'LocalFlix');
  assert.equal(exeMeta.CompanyName, pkg.author);
  assert(exeMeta.ProductVersion.startsWith(pkg.version));
}
function record(out, checking) {
  const files = [...names, app].map((name) => {
    const file = path.join(out, name);
    return { name, size: executable(file), sha256: hash(file), signature: signature(file) };
  });
  const sums =
    files
      .map((f) => f.sha256 + '  ' + f.name)
      .join('\n') + '\n';
  const metadata = path.join(out, 'BUILD_INFO.json'),
    checksums = path.join(out, 'SHA256SUMS.txt');
  if (checking) {
    const info = JSON.parse(fs.readFileSync(metadata, 'utf8'));
    assert.equal(info.version, pkg.version);
    assert.equal(fs.readFileSync(checksums, 'utf8'), sums);
    assert.deepEqual(info.files, files);
  } else {
    let commit = null,
      dirty = null;
    try {
      commit = git('rev-parse', 'HEAD');
      dirty = Boolean(git('status', '--porcelain'));
    } catch {
      console.warn('Git metadata unavailable');
    }
    const info = {
      name: pkg.build.productName,
      version: pkg.version,
      buildDate: new Date().toISOString(),
      commit,
      uncommittedChangesIncluded: dirty,
      target: 'Windows',
      architecture: 'x64',
      node: process.version,
      electron: version('electron'),
      electronBuilder: version('electron-builder'),
      files,
    };
    fs.writeFileSync(metadata, JSON.stringify(info, null, 2) + '\n');
    fs.writeFileSync(checksums, sums);
    for (const docName of RELEASE_DOCS) {
      if (!fs.existsSync('docs/' + docName)) continue;
      const doc = fs
        .readFileSync('docs/' + docName, 'utf8')
        .replaceAll('{{VERSION}}', pkg.version)
        .replaceAll('{{SIGNING}}', files[0].signature === 'Valid' ? 'Signed' : 'Unsigned');
      fs.writeFileSync(path.join(out, docName), doc);
    }
    if (fs.existsSync('build/THIRD_PARTY_NOTICES.txt')) {
      fs.copyFileSync(
        'build/THIRD_PARTY_NOTICES.txt',
        path.join(out, 'THIRD_PARTY_NOTICES.txt')
      );
    }
  }
  console.table(files);
}
async function main() {
  assert(process.platform === 'win32' && process.arch === 'x64', 'Use x64 Windows');
  assert(
    require('semver').satisfies(process.version, pkg.engines.node),
    'Use Node.js 22.14 or newer'
  );
  const release = path.resolve(require('./release-path.cjs'));
  if (mode === 'verify') {
    verifyPackage(release);
    record(release, true);
    return;
  }
  assert(['dir', 'all', 'nsis', 'portable'].includes(mode));
  const electronDist = path.dirname(require('electron'));
  assert.equal(
    fs.readFileSync(path.join(electronDist, 'version'), 'utf8').trim(),
    version('electron')
  );
  for (const file of [
    'node_modules/ffmpeg-static/ffmpeg.exe',
    'node_modules/ffprobe-static/bin/win32/x64/ffprobe.exe',
  ]) {
    cp.execFileSync(file, ['-version'], { windowsHide: true });
  }
  await require('sharp')('build/icon.png').metadata();
  cp.execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'build:fast'], {
    stdio: 'inherit',
    windowsHide: true,
  });
  require('./notices.cjs');
  fs.mkdirSync('.vite', { recursive: true });
  const stage = fs.mkdtempSync(path.resolve('.vite', 'package-'));
  process.env.ELECTRON_BUILDER_COMPRESSION_LEVEL ??= '5';
  await builder.build({
    targets: builder.Platform.WINDOWS.createTarget(
      mode === 'all' ? ['nsis', 'portable'] : [mode],
      builder.Arch.x64
    ),
    config: { directories: { output: stage }, electronDist },
    publish: 'never',
  });
  verifyPackage(stage);
  if (mode === 'all' || mode === 'nsis')
    require('./after-pack.cjs').verifyRemovalPlan(path.join(stage, 'win-unpacked'));
  if (mode === 'all') record(stage, false);
  if (mode === 'nsis' || mode === 'portable')
    executable(path.join(stage, names[mode === 'nsis' ? 0 : 1]));
  fs.mkdirSync(release, { recursive: true });
  const prior = fs.mkdtempSync(path.resolve('.vite', 'previous-'));
  const keep = [
    'win-unpacked',
    ...names,
    names[0] + '.blockmap',
    'BUILD_INFO.json',
    'SHA256SUMS.txt',
    ...RELEASE_DOCS,
    'THIRD_PARTY_NOTICES.txt',
  ];
  for (const name of keep) {
    const next = path.join(stage, name),
      dest = path.join(release, name);
    if (!fs.existsSync(next)) continue;
    if (fs.existsSync(dest)) fs.renameSync(dest, path.join(prior, name));
    fs.renameSync(next, dest);
  }
  console.log('Verified output:', release);
}
module.exports = { verifyPackage, record };
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
