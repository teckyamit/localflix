'use strict';
// Windows only. The real preview never launches the installed executable or edits a source.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { createHash } = require('node:crypto'),
  { spawn, spawnSync } = require('node:child_process');
const { DatabaseSync } = require('node:sqlite');
const { copyLibrary } = require('./preview-study-sequence.cjs');
const project = path.resolve(__dirname, '..'),
  build = path.join(project, 'out', 'Real-Library');
const home = path.join(process.env.LOCALAPPDATA, 'LocalFlix-Real-Library');
const sessions = path.join(home, 'sessions'),
  backups = path.join(home, 'backups');
const pointer = path.join(home, 'current.json'),
  courses = path.join(home, 'course-supplement.json');
const source = path.join(process.env.APPDATA, 'LocalFlix', 'database.db');
const digest = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const json = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, value) =>
  fs.writeFileSync(file, JSON.stringify(value, null, 2), { flag: 'wx' });
const table = (db, name) => db.prepare('SELECT * FROM "' + name + '"').all();
const check = (db) => {
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
};
function regular(f) {
  const stat = fs.lstatSync(f);
  assert(
    !stat.isSymbolicLink() &&
      (!stat.isFile() || stat.nlink === 1) &&
      fs.realpathSync.native(f).toLowerCase() === path.resolve(f).toLowerCase(),
    'Linked path refused: ' + f
  );
}
function folders() {
  for (const f of [home, sessions, backups]) {
    fs.mkdirSync(f, { recursive: true });
    regular(f);
  }
}
function executable() {
  const info = json(path.join(build, 'current.json'));
  assert(/^Build-[a-zA-Z0-9_-]+$/.test(info.name));
  const dir = path.join(build, info.name, 'win-unpacked'),
    exe = path.join(dir, 'LocalFlix.exe');
  assert.equal(digest(exe), info.exe, 'Unexpected preview executable');
  assert.equal(
    digest(path.join(dir, 'resources', 'app.asar')),
    info.asar,
    'Unexpected preview package'
  );
  return exe;
}
function verifiedFile(a, b) {
  regular(a);
  const hash = digest(a);
  fs.copyFileSync(a, b, fs.constants.COPYFILE_EXCL);
  assert.equal(digest(b), hash);
  assert.equal(digest(a), hash);
}
function copyTree(from, to, onlyJson = false) {
  regular(from);
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name),
      b = path.join(to, entry.name);
    if (entry.isDirectory()) copyTree(a, b, onlyJson);
    else if (!onlyJson || entry.name.endsWith('.json')) verifiedFile(a, b);
  }
}
function guardMedia(rows) {
  assert(rows.length > 0, 'The personal catalog has no videos.');
  for (const v of rows) {
    assert(
      path.isAbsolute(v.filePath) &&
        !/(?:^|[\\/])LocalFlix-Smooth-Sidebar[\\/]|[\\/]Samples[\\/][\w-]+[\\/][\w-]+[\\/]/i.test(
          v.filePath
        ),
      'Sample or relative media path refused'
    );
    assert(/^[\w-]+$/.test(v.id));
  }
}
function accessible(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const s = fs.fstatSync(fd);
    return s.isFile() && s.size > 0 && fs.readSync(fd, Buffer.alloc(1), 0, 1, 0) === 1;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
function insert(db, name, row) {
  const cols = Object.keys(row);
  const stmt = db.prepare(
    'INSERT INTO "' +
      name +
      '" ("' +
      cols.join('","') +
      '") VALUES (' +
      cols.map(() => '?').join(',') +
      ')'
  );
  stmt.run(...Object.values(row));
}
// Preserve historical import snapshots. Only copy a manual flag when the same
// source row already has exactly the same assigned local video.
function collectCourses(reports, manual) {
  const result = [];
  for (const list of table(reports, 'Playlist')) {
    const state = JSON.parse(list.courseState || '{}');
    if (!state.source || !state.report) continue;
    const prior = manual
      .prepare('SELECT courseState FROM Playlist WHERE name=? AND profileId=?')
      .get(list.name, list.profileId);
    const decisions = JSON.parse(prior?.courseState || '{}').source?.entries || [];
    for (const row of decisions.filter((r) => r.manual)) {
      const entry = state.source.entries.find((r) => r.position === row.position);
      assert(
        entry &&
          row.local &&
          entry.local === row.local &&
          entry.title === row.title &&
          entry.youtube === row.youtube,
        'Conflicting course decision for ' + list.name
      );
      entry.manual = true;
    }
    const items = reports
      .prepare('SELECT * FROM PlaylistVideo WHERE playlistId=? ORDER BY "order"')
      .all(list.id);
    const mapping = reports
      .prepare('SELECT folderId FROM StudySource WHERE playlistId=?')
      .get(list.id);
    const files = items.map((item) =>
      reports.prepare('SELECT id,profileId,filePath FROM Video WHERE id=?').get(item.videoId)
    );
    result.push({ list: { ...list, courseState: JSON.stringify(state) }, items, mapping, files });
  }
  return result;
}
function supplement(db, details) {
  const applied = [];
  for (const { list, items, mapping, files } of details) {
    const old = db
      .prepare('SELECT * FROM Playlist WHERE id=? OR (profileId=? AND name=?)')
      .get(list.id, list.profileId, list.name);
    if (old?.courseState) continue; // Newer personal course state always wins.
    const same = files.every((v) =>
      db
        .prepare('SELECT 1 FROM Video WHERE id=? AND profileId=? AND filePath=?')
        .get(v.id, v.profileId, v.filePath)
    );
    if (
      !same ||
      (old && (old.id !== list.id || old.profileId !== list.profileId || old.name !== list.name))
    ) {
      console.warn(
        'Course no longer matches the current catalog. Keeping the personal version:',
        list.name
      );
      continue;
    }
    if (old) {
      const ids = db
        .prepare('SELECT videoId FROM PlaylistVideo WHERE playlistId=?')
        .all(old.id)
        .map((r) => r.videoId);
      if (ids.length !== items.length || !items.every((r) => ids.includes(r.videoId))) continue;
      // Keep the personal custom order intact alongside the imported sequence.
      db.prepare('UPDATE Playlist SET courseState=? WHERE id=?').run(list.courseState, old.id);
    } else {
      if (
        mapping &&
        !db
          .prepare('SELECT 1 FROM StudySource WHERE folderId=? AND playlistId IS NULL')
          .get(mapping.folderId)
      )
        continue;
      insert(db, 'Playlist', list);
      for (const item of items) insert(db, 'PlaylistVideo', item);
      if (mapping)
        db.prepare('UPDATE StudySource SET playlistId=? WHERE folderId=?').run(
          list.id,
          mapping.folderId
        );
    }
    applied.push(list.name);
  }
  return applied;
}
const tables = [
  'Profile',
  'Folder',
  'Video',
  'Playlist',
  'PlaylistVideo',
  'Favorite',
  'WatchHistory',
  'Tag',
  'VideoTag',
  'SearchHistory',
  'Settings',
  'StudySource',
  'StudyOverride',
];
function populate(snapshot, file, details) {
  const original = new DatabaseSync(snapshot, { readOnly: true }),
    db = new DatabaseSync(file);
  const cache = path.join(path.dirname(file), 'thumbnails'),
    srcCache = path.join(path.dirname(source), 'thumbnails');
  fs.mkdirSync(cache);
  try {
    original.exec('PRAGMA trusted_schema=OFF');
    const videos = table(original, 'Video');
    guardMedia(videos);
    const ids = new Set(videos.map((v) => v.id));
    const expected = original
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => r.name);
    assert.deepEqual(
      expected.sort(),
      [...tables].sort(),
      'Unknown library schema. The source has been preserved.'
    );
    db.exec(
      'PRAGMA foreign_keys=ON;' +
        fs.readFileSync(path.join(project, 'prisma', 'runtime.sql'), 'utf8') +
        '; PRAGMA user_version=3; BEGIN IMMEDIATE;'
    );
    let copied = 0;
    for (const name of tables) {
      const cols = original
        .prepare('PRAGMA table_info("' + name + '")')
        .all()
        .map((c) => c.name);
      assert(cols.every((c) => /^\w+$/.test(c)));
      const stmt = db.prepare(
        'INSERT INTO "' +
          name +
          '" ("' +
          cols.join('","') +
          '") VALUES (' +
          cols.map(() => '?').join(',') +
          ')'
      );
      for (const row of name === 'Video' ? videos : table(original, name)) {
        if (name === 'Video') {
          const old = row.thumbnail;
          row.thumbnail = null;
          if (
            old &&
            path.dirname(old).toLowerCase() === srcCache.toLowerCase() &&
            /^[\w-]+\.(jpe?g|webp|png)$/i.test(path.basename(old)) &&
            fs.existsSync(old) &&
            fs.statSync(old).size > 0
          ) {
            row.thumbnail = path.join(cache, row.id + path.extname(old));
            verifiedFile(old, row.thumbnail);
            copied++;
          }
        }
        if (name === 'Folder') row.watcherEnabled = 0;
        if (name === 'Settings') {
          row.autoScan = 0;
          row.startupScan = 0;
          row.onboardingCompleted = 1;
          row.preferences = JSON.stringify({
            ...JSON.parse(row.preferences || '{}'),
            autoScan: false,
            startupScan: false,
            dontShowQuickStart: true,
            closeAction: 'exit',
          });
        }
        stmt.run(...cols.map((c) => row[c]));
      }
    }
    if (fs.existsSync(srcCache))
      for (const name of fs.readdirSync(srcCache)) {
        const match = /^([\w-]+)-hero\.jpg$/i.exec(name);
        if (match && ids.has(match[1]))
          verifiedFile(path.join(srcCache, name), path.join(cache, name));
      }
    const extra = supplement(db, details);
    const ordered = (d) => d.prepare('SELECT id,profileId,filePath FROM Video ORDER BY id').all();
    assert.deepEqual(ordered(db), ordered(original));
    for (const name of ['WatchHistory', 'Favorite', 'Profile', 'StudyOverride'])
      assert.deepEqual(table(db, name), table(original, name));
    check(db);
    db.exec('COMMIT');
    check(db);
    const available = videos.filter((r) => accessible(r.filePath)).length;
    assert(available > 0, 'None of the personal files can be opened. Check your drives.');
    return {
      videos: videos.length,
      available,
      unavailable: videos.length - available,
      thumbnails: copied,
      extra,
    };
  } finally {
    original.close();
    db.close();
  }
}
function sessionFor(id) {
  assert(/^Session-[\w-]+$/.test(id));
  const root = path.join(sessions, id),
    data = path.join(root, 'Data'),
    file = path.join(data, 'database.db');
  const marker = path.join(root, 'real-library.json');
  for (const f of [root, data, file, marker]) regular(f);
  const meta = json(marker);
  assert(meta.id === id && meta.kind === 'localflix-real-v1');
  return { root, data, file, meta };
}
function createSession() {
  folders();
  regular(source);
  const dir = fs.mkdtempSync(path.join(backups, 'Personal-')),
    snapshot = path.join(dir, 'database.db');
  copyLibrary(source, snapshot);
  const sourceHash = digest(snapshot);
  const root = fs.mkdtempSync(path.join(sessions, 'Session-')),
    id = path.basename(root),
    data = path.join(root, 'Data'),
    file = path.join(data, 'database.db');
  fs.mkdirSync(data);
  const info = populate(snapshot, file, fs.existsSync(courses) ? json(courses) : []);
  for (const name of ['player_data', 'profiles']) {
    const from = path.join(path.dirname(source), name);
    if (fs.existsSync(from)) copyTree(from, path.join(data, name), true);
  }
  assert.equal(
    digest(source),
    sourceHash,
    'Personal library changed during the copy. Please retry when it is closed.'
  );
  const meta = {
    kind: 'localflix-real-v1',
    id,
    source,
    sourceHash,
    created: new Date().toISOString(),
    snapshot,
    ...info,
  };
  write(path.join(root, 'real-library.json'), meta);
  return sessionFor(id);
}
function alive(session) {
  const pidFile = path.join(session.root, 'pid.txt');
  if (!fs.existsSync(pidFile)) return false;
  const pid = Number(fs.readFileSync(pidFile, 'utf8'));
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code !== 'ESRCH';
  }
}
function backupSession(session) {
  assert(
    !alive(session),
    'Quit the real preview, including its tray icon, before refreshing. No changes made.'
  );
  const dir = fs.mkdtempSync(path.join(backups, 'Preview-'));
  const initial = digest(session.file);
  copyTree(session.root, dir);
  assert(
    !alive(session) &&
      initial === digest(session.file) &&
      digest(path.join(dir, 'Data', 'database.db')) === initial,
    'Session changed during backup.'
  );
  const db = new DatabaseSync(path.join(dir, 'Data', 'database.db'), { readOnly: true });
  try {
    check(db);
  } finally {
    db.close();
  }
  console.log('Verified previous session backup', dir);
  return dir;
}
function select(mode) {
  folders();
  assert(['launch', 'refresh', 'resume'].includes(mode));
  const old = fs.existsSync(pointer) ? sessionFor(json(pointer).id) : null;
  if (mode === 'resume' && !old) throw Error('No saved real-library session. Use option 1.');
  if (old && mode !== 'refresh') {
    if (!alive(old)) {
      const db = new DatabaseSync(old.file, { readOnly: true });
      try {
        check(db);
        guardMedia(table(db, 'Video'));
      } finally {
        db.close();
      }
    }
    if (mode === 'launch' && fs.existsSync(source) && digest(source) !== old.meta.sourceHash)
      console.log(
        'Your personal database has changed. Choose 2 to refresh from it after quitting this preview.'
      );
    return old;
  }
  if (old) backupSession(old);
  const fresh = createSession();
  const tmp = path.join(home, fresh.meta.id + '.tmp');
  write(tmp, { id: fresh.meta.id });
  fs.renameSync(tmp, pointer);
  return fresh;
}
function launch(mode) {
  if (mode === 'synthetic') {
    const result = spawnSync(
      process.execPath,
      [path.join(__dirname, 'preview-smooth-sidebar.cjs'), 'library'],
      { stdio: 'inherit', windowsHide: true }
    );
    if (result.error) throw result.error;
    assert.equal(result.status, 0, 'Synthetic preview failed');
    return;
  }
  const exe = executable(),
    session = select(mode);
  console.log('Isolated real library', session.data, session.meta);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(exe, ['--user-data-dir=' + session.data], {
    cwd: session.root,
    env,
    detached: true,
    stdio: 'ignore',
  });
  child.once('error', (err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
  child.once('spawn', () => {
    if (!alive(session)) fs.writeFileSync(path.join(session.root, 'pid.txt'), String(child.pid));
    child.unref();
  });
}
if (require.main === module) {
  try {
    launch(process.argv[2] || 'launch');
  } catch (e) {
    console.error('Real-library preview could not start.', e.message);
    process.exitCode = 1;
  }
}
module.exports = {
  home,
  source,
  sessions,
  courses,
  folders,
  createSession,
  sessionFor,
  backupSession,
  select,
  guardMedia,
  collectCourses,
  supplement,
  executable,
  accessible,
  digest,
};
