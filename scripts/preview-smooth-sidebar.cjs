'use strict';
// Standalone local preview only. No production path fallback and no updater or rescan.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const project = path.resolve(__dirname, '..');
const config = path.join(project, '.vite', 'smooth-session.json');
const local = fs.existsSync(config) ? JSON.parse(fs.readFileSync(config, 'utf8')) : {};
const build = process.env.LOCALFLIX_SMOOTH_BUILD || local.build || path.join(project, 'out', 'Smooth-Sidebar');
const exe = path.join(build, 'win-unpacked', 'LocalFlix.exe');
const home = path.join(os.tmpdir(), 'LocalFlix-Smooth-Sidebar');
const latest = path.join(home, 'last-session.txt');
const digest = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function verifiedSource(root) {
  const file = process.env.LOCALFLIX_BASELINE_DB || local.catalog || '';
  const copy = path.join(root, 'catalog-copy.db');
  function stable() {
    if (!fs.existsSync(file) || ['-wal', '-shm', '-journal'].some((s) => fs.existsSync(file + s)))
      throw Error('A closed 639-item snapshot is unavailable. Try the empty session.');
    return digest(file);
  }
  const hash = stable();
  fs.copyFileSync(file, copy, fs.constants.COPYFILE_EXCL);
  assert.equal(hash, stable());
  assert.equal(hash, digest(copy));
  const db = new DatabaseSync(copy, { readOnly: true });
  db.exec('PRAGMA trusted_schema=OFF');
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM Video').get().n, 639);
  return db;
}
function seed(root, db) {
  const catalog = verifiedSource(root);
  try {
    const thumbs = path.join(root, 'Data', 'thumbnails'),
      media = path.join(root, 'Samples');
    fs.mkdirSync(thumbs);
    fs.mkdirSync(media);
    const clip = path.join(root, 'preview.mp4');
    execFileSync(
      path.join(project, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe'),
      [
        '-nostdin',
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=320x180:rate=8',
        '-t',
        '20',
        '-c:v',
        'libx264',
        '-crf',
        '34',
        '-pix_fmt',
        'yuv420p',
        clip,
      ],
      { windowsHide: true }
    );
    const poster = path.join(root, 'poster.jpg');
    execFileSync(
      path.join(project, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe'),
      [
        '-nostdin',
        '-v',
        'error',
        '-i',
        path.join(project, 'build', 'icon.png'),
        '-vf',
        'scale=160:160',
        '-frames:v',
        '1',
        poster,
      ],
      { windowsHide: true }
    );
    const folders = new Map();
    const safeId = (s) => {
      assert(/^[\w-]+$/.test(s));
      return s;
    };
    // Project data into an empty current-format library. Never initialize the legacy copy.
    db.exec('BEGIN');
    for (const table of [
      'Profile',
      'Folder',
      'Video',
      'Playlist',
      'PlaylistVideo',
      'Favorite',
      'WatchHistory',
      'Tag',
      'VideoTag',
    ]) {
      const cols = new Set(
        db
          .prepare('PRAGMA table_info(' + table + ')')
          .all()
          .map((v) => v.name)
      );
      const rows = catalog.prepare('SELECT * FROM ' + table).all();
      if (!rows.length) continue;
      const keys = Object.keys(rows[0]).filter((k) => cols.has(k));
      const insert = db.prepare(
        'INSERT INTO "' +
          table +
          '" ("' +
          keys.join('","') +
          '") VALUES (' +
          keys.map(() => '?').join(',') +
          ')'
      );
      for (const row of rows) {
        if (table === 'Folder') {
          row.path = path.join(media, safeId(row.id));
          folders.set(row.id, row.path);
          fs.mkdirSync(row.path);
          row.watcherEnabled = 0;
          row.status = 'IDLE';
        }
        if (table === 'Playlist') row.coverImage = null;
        if (table === 'Video') {
          // Keep readable titles and grouping, with no filesystem link to the original files.
          const id = safeId(row.id),
            dir = path.join(folders.get(row.folderId) ?? media, id);
          fs.mkdirSync(dir);
          const basename = path
            .parse(row.filePath)
            .name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
            .slice(0, 95);
          row.filePath = path.join(dir, (basename || id) + '.mp4');
          row.folder = path.dirname(dir);
          fs.copyFileSync(clip, row.filePath, fs.constants.COPYFILE_EXCL);
          row.thumbnail = path.join(thumbs, id + '.jpg');
          fs.copyFileSync(poster, row.thumbnail, fs.constants.COPYFILE_EXCL);
        }
        insert.run(...keys.map((k) => row[k]));
      }
    }
    const id = db.prepare('SELECT id FROM Profile WHERE isDefault=1 LIMIT 1').get()?.id;
    db.prepare(
      'INSERT INTO Settings(activeProfileId,defaultProfileId,preferences,onboardingCompleted,startupScan,autoScan,updatedAt) VALUES (?,?,?,1,0,0,CURRENT_TIMESTAMP)'
    ).run(id, id, JSON.stringify({ dontShowQuickStart: true, closeAction: 'exit' }));
    db.exec('COMMIT');
  } finally {
    catalog.close();
  }
}
function prepare(mode) {
  fs.mkdirSync(home, { recursive: true });
  const fresh = mode !== 'reopen';
  const root = fresh
    ? fs.mkdtempSync(path.join(home, 'Session-'))
    : path.join(home, fs.readFileSync(latest, 'utf8').trim());
  assert(
    path.dirname(root) === home && /^Session-[\w-]+$/.test(path.basename(root)),
    'Invalid preview session.'
  );
  const data = path.join(root, 'Data'),
    file = path.join(data, 'database.db');
  if (fresh) {
    fs.mkdirSync(data);
    const db = new DatabaseSync(file);
    try {
      db.exec(
        'PRAGMA foreign_keys=ON;' +
          fs.readFileSync(path.join(project, 'prisma', 'runtime.sql'), 'utf8') +
          '; PRAGMA user_version=3;'
      );
      if (mode === 'library') seed(root, db);
      assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
      assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    } finally {
      db.close();
    }
    fs.writeFileSync(path.join(root, 'preview.txt'), mode);
  }
  assert(
    fs.existsSync(file) && fs.existsSync(path.join(root, 'preview.txt')),
    'Previous preview unavailable. Create a new session.'
  );
  for (const p of [home, root, data, file])
    assert(!fs.lstatSync(p).isSymbolicLink(), 'Unexpected link in preview.');
  return { root, data };
}
if (require.main === module) {
  try {
    const mode = process.argv[2];
    assert(['empty', 'library', 'reopen'].includes(mode), 'Choose a preview session.');
    assert(
      fs.existsSync(exe),
      'Smooth Sidebar preview build is missing. Rebuild the isolated preview first.'
    );
    if (mode === 'reopen' && !fs.existsSync(latest))
      throw Error('No previous sidebar session. Choose 1 or 2 first.');
    const { root, data } = prepare(mode);
    console.log('Opening isolated preview', data);
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(exe, ['--user-data-dir=' + data], {
      cwd: root,
      env,
      detached: true,
      stdio: 'ignore',
    });
    child.once('error', (err) => {
      console.error(err.message);
      process.exitCode = 1;
    });
    child.once('spawn', () => {
      fs.writeFileSync(latest, path.basename(root));
      child.unref();
    });
  } catch (err) {
    console.error('Preview could not start.', err.message);
    process.exitCode = 1;
  }
}
module.exports = { prepare, exe };
