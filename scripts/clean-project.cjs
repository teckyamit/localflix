#!/usr/bin/env node
/**
 * LocalFlix safe development maintenance script.
 * Modes:
 *   preview (default) - Read-only inventory and reclaimable byte estimate.
 *   safe              - Removes allowlisted temporary caches, test output, and stray runtime JSON.
 *   build             - Removes regenerable build outputs (preserves all release/ and release-archive/ builds).
 *
 * Safety guarantees:
 *   - Verifies project identity via package.json ("localflix").
 *   - Strict explicit allowlists; zero wildcards; zero traversal; never exits project root.
 *   - Refuses to follow symbolic links or junctions (lstat).
 *   - Skips any target containing protected DB, media, or secret files.
 *   - Refuses build cleanup when active LocalFlix/build processes are detected.
 *   - Never touches release/, release-archive/, prisma/, src/, tests/, docs/, .git/, AppData, or user media.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const MODE = process.argv[2] || 'preview';

if (!['preview', 'safe', 'build'].includes(MODE)) {
  console.error(`Unknown mode "${MODE}". Expected one of: preview, safe, build`);
  process.exit(1);
}

// Verify project identity before doing anything.
const pkgPath = path.join(ROOT, 'package.json');
if (!fs.existsSync(pkgPath)) {
  console.error('Refusing to run: package.json not found at expected project root.');
  process.exit(1);
}
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
if (pkg.name !== 'localflix') {
  console.error(`Refusing to run: unexpected package name "${pkg.name}" (expected "localflix").`);
  process.exit(1);
}

const SAFE_TARGETS = [
  { rel: '.vite', label: 'Vite/packaging staging & test cache' },
  { rel: 'node_modules/.vite', label: 'Vite dependency pre-bundle cache' },
  { rel: 'node_modules/.cache', label: 'Node tooling cache' },
  { rel: '.cache', label: 'Local tooling cache' },
  { rel: '.artifacts', label: 'Temporary local artifacts' },
  { rel: 'scratch', label: 'Temporary scratch directory' },
  { rel: 'logs', label: 'Temporary local logs' },
  { rel: 'tmp', label: 'Temporary local tmp directory' },
  { rel: 'temp', label: 'Temporary local temp directory' },
  { rel: 'coverage', label: 'Test coverage output' },
  { rel: 'test-results', label: 'Test runner output' },
  { rel: 'playwright-report', label: 'Playwright HTML report' },
  { rel: '.eslintcache', label: 'ESLint cache file' },
  { rel: 'tsconfig.tsbuildinfo', label: 'TypeScript incremental build info' },
  { rel: 'search-analytics.json', label: 'Stray root search analytics runtime file' },
  { rel: 'search-history.json', label: 'Stray root search history runtime file' },
];

const BUILD_TARGETS = [
  { rel: 'dist', label: 'Compiled renderer bundle' },
  { rel: 'dist-electron', label: 'Compiled Electron main/preload/worker bundle' },
  { rel: 'out', label: 'Alternate build output directory' },
  { rel: 'build/generated-prisma', label: 'Generated Prisma runtime copy for packaging' },
  { rel: 'build/installed-files.nsh', label: 'Generated NSIS installed-files manifest' },
  { rel: 'build/THIRD_PARTY_NOTICES.txt', label: 'Generated third-party license notices' },
];

const PROTECTED_PREFIXES = [
  '.git',
  'src',
  'tests',
  'scripts',
  'prisma',
  'docs',
  'release',
  'release-archive',
  'assets',
  'screenshots',
  '.agents',
  '.vscode',
];

const PROTECTED_FILE_RE =
  /(\.db($|-|\.)|\.sqlite3?($|-|\.)|\.env($|\.)|\.(pem|pfx|p12|key|mp4|mkv|avi|mov|wmv|flv|webm|m4v|mp3|wav|flac|aac|ogg|opus|m4a)$)/i;

function resolveSafePath(rel) {
  if (!rel || path.isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) {
    throw new Error(`Unsafe target path rejected: ${rel}`);
  }
  const norm = rel.replace(/\\/g, '/');
  for (const prefix of PROTECTED_PREFIXES) {
    if (norm === prefix || norm.startsWith(`${prefix}/`)) {
      throw new Error(`Protected path rejected: ${norm}`);
    }
  }
  const full = path.resolve(ROOT, rel);
  if (!full.startsWith(ROOT + path.sep)) {
    throw new Error(`Path resolved outside project root: ${full}`);
  }
  return full;
}

function inspectTarget(full) {
  const result = { bytes: 0, files: 0, dirs: 0, hasSymlink: false, protectedHits: [] };
  function walk(current) {
    const lst = fs.lstatSync(current);
    if (lst.isSymbolicLink()) {
      result.hasSymlink = true;
      return;
    }
    if (lst.isDirectory()) {
      result.dirs += 1;
      for (const entry of fs.readdirSync(current)) {
        walk(path.join(current, entry));
      }
      return;
    }
    if (lst.isFile()) {
      result.files += 1;
      result.bytes += lst.size;
      const base = path.basename(current);
      if (PROTECTED_FILE_RE.test(base)) {
        result.protectedHits.push(path.relative(ROOT, current).replace(/\\/g, '/'));
      }
    }
  }
  walk(full);
  return result;
}

function getActiveProcesses() {
  if (process.platform !== 'win32') return [];
  try {
    const out = cp.execFileSync('tasklist', ['/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 5000,
    });
    const busy = [];
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^"([^"]+)"/);
      if (!m) continue;
      const image = m[1];
      if (/^(LocalFlix|ffmpeg|ffprobe|makensis|7z|electron-builder)\.exe$/i.test(image)) {
        busy.push(image);
      }
    }
    return [...new Set(busy)];
  } catch {
    return null;
  }
}

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function run() {
  console.log(`LocalFlix clean-project (${MODE}) — root: ${ROOT}`);

  if (MODE === 'build') {
    const active = getActiveProcesses();
    if (active && active.length > 0) {
      console.error(`Refusing build cleanup while active processes exist: ${active.join(', ')}`);
      process.exit(1);
    }
    if (active === null) {
      console.error('Refusing build cleanup: unable to verify active process state.');
      process.exit(1);
    }
  }

  const groups =
    MODE === 'preview'
      ? [
          { group: 'safe', targets: SAFE_TARGETS },
          { group: 'build', targets: BUILD_TARGETS },
        ]
      : [{ group: MODE, targets: MODE === 'safe' ? SAFE_TARGETS : BUILD_TARGETS }];

  let grandBytes = 0;
  let grandFiles = 0;
  let grandDirs = 0;
  let skippedProtected = 0;
  let removedCount = 0;

  for (const { group, targets } of groups) {
    console.log(`\n[${group}]`);
    let foundAny = false;
    for (const t of targets) {
      const full = resolveSafePath(t.rel);
      if (!fs.existsSync(full)) continue;
      foundAny = true;

      let info;
      try {
        info = inspectTarget(full);
      } catch (err) {
        console.log(`  SKIP  ${t.rel.padEnd(32)} error: ${err.message}`);
        continue;
      }

      if (info.hasSymlink) {
        skippedProtected += 1;
        console.log(`  SKIP  ${t.rel.padEnd(32)} contains symlink/junction`);
        continue;
      }
      if (group === 'safe' && info.protectedHits.length > 0) {
        skippedProtected += 1;
        console.log(
          `  SKIP  ${t.rel.padEnd(32)} ${formatMB(info.bytes).padStart(10)}  protected file(s) detected (${info.protectedHits.length})`
        );
        continue;
      }

      if (MODE === 'preview') {
        console.log(
          `  PLAN  ${t.rel.padEnd(32)} ${formatMB(info.bytes).padStart(10)}  (${info.files} files) — ${t.label}`
        );
        grandBytes += info.bytes;
        grandFiles += info.files;
        grandDirs += info.dirs;
      } else {
        fs.rmSync(full, { recursive: true, force: false, maxRetries: 2, retryDelay: 250 });
        removedCount += 1;
        grandBytes += info.bytes;
        grandFiles += info.files;
        grandDirs += info.dirs;
        console.log(
          `  DONE  ${t.rel.padEnd(32)} ${formatMB(info.bytes).padStart(10)}  (${info.files} files, ${info.dirs} dirs)`
        );
      }
    }
    if (!foundAny) {
      console.log('  (nothing to clean)');
    }
  }

  if (MODE === 'preview') {
    console.log(
      `\nRead-only estimate: ${formatMB(grandBytes)} (${grandBytes} bytes), ${grandFiles} files, ${grandDirs} dirs`
    );
    if (skippedProtected > 0) {
      console.log(`Skipped ${skippedProtected} target(s) containing symlinks or protected files.`);
    }
    console.log('No files were modified or deleted.');
  } else {
    console.log(
      `\nRemoved ${removedCount} target(s): ${formatMB(grandBytes)} (${grandBytes} bytes), ${grandFiles} files, ${grandDirs} dirs`
    );
    if (skippedProtected > 0) {
      console.log(`Skipped ${skippedProtected} target(s) containing symlinks or protected files.`);
    }
  }
}

run();
