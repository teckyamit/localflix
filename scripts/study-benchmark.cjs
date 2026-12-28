const path = require('node:path'),
  fs = require('node:fs'),
  os = require('node:os'),
  assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'StudyBench-'));
const { DatabaseSync } = require('node:sqlite');
const { buildSync } = require('esbuild');
function moduleAt(file) {
  const out = path.join(root, path.basename(file) + '.cjs');
  buildSync({
    entryPoints: [file],
    outfile: out,
    platform: 'node',
    format: 'cjs',
    bundle: true,
    packages: 'external',
    banner: { js: 'module.paths.unshift(' + JSON.stringify(path.resolve('node_modules')) + ');' },
  });
  return require(out);
}
const { orderLectures } = moduleAt('src/shared/lecture-order.ts');
const { StudyPlaylists } = moduleAt('src/main/services/study-playlists.ts');
const { initializeStorage } = moduleAt('src/main/storage.ts');
const { accepted, copyAccepted } = require('./preview-study.cjs');
const { hash, inspect, compare } = require('./reconciliation.cjs');
async function run() {
  const fingerprint = hash(accepted),
    before = copyAccepted(root),
    copy = path.join(root, 'database.db');
  initializeStorage(copy, 'prisma/runtime.sql');
  initializeStorage(copy, 'prisma/runtime.sql');
  const after = inspect(copy);
  assert.equal(after.StudySource.size + after.StudyOverride.size, 0);
  delete after.StudySource;
  delete after.StudyOverride;
  for (const v of Object.values(compare(before, after)))
    assert.equal(v.added.length + v.removed.length + v.changed.length, 0);
  assert.equal(fingerprint, hash(accepted));
  console.log(
    'All original rows identical on migration and reopen',
    Object.fromEntries(Object.entries(after).map(([t, m]) => [t, m.size]))
  );
  for (const size of [10, 50, 111, 250, 500, 1000]) {
    const file = path.join(root, size + '.db');
    initializeStorage(file, 'prisma/runtime.sql');
    const db = new PrismaClient({ datasourceUrl: 'file:' + file });
    const folder = path.join(root, 'Unit ' + size);
    await db.profile.create({ data: { id: 's', name: 'Study' } });
    await db.folder.create({
      data: { id: 'f', profileId: 's', name: 'Bench', path: folder, studySource: { create: {} } },
    });
    const row = (i) => ({
      id: String(i),
      profileId: 's',
      folderId: 'f',
      filePath: path.join(folder, 'Lecture ' + i + '.mp4'),
    });
    const videos = Array.from({ length: size }, (_, i) => row(size - i));
    await db.video.createMany({ data: videos });
    const sync = new StudyPlaylists(db, () => true);
    const start = performance.now(),
      memory = process.memoryUsage().rss;
    const sorted = orderLectures(videos);
    const sort = performance.now() - start;
    assert.equal(sorted[0].id, '1');
    const ledger = new DatabaseSync(file);
    ledger.exec('CREATE TABLE tally (n INTEGER);INSERT INTO tally VALUES(0);');
    for (const table of ['Playlist', 'PlaylistVideo', 'StudySource'])
      for (const op of ['INSERT', 'UPDATE', 'DELETE'])
        ledger.exec(
          'CREATE TRIGGER ' +
            table +
            op +
            ' AFTER ' +
            op +
            ' ON ' +
            table +
            ' BEGIN UPDATE tally SET n=n+1;END;'
        );
    const count = () => Number(ledger.prepare('SELECT n FROM tally').get().n);
    let last = performance.now(),
      lag = 0;
    const timer = setInterval(() => {
      const now = performance.now();
      lag = Math.max(lag, now - last - 5);
      last = now;
    }, 5);
    const begin = performance.now();
    await sync.apply('s', 'f');
    const create = performance.now() - begin,
      created = count();
    await db.video.create({ data: row(size + 1) });
    const added = performance.now();
    await sync.reconcile();
    const increment = performance.now() - added,
      updated = count() - created;
    await sync.reconcile();
    assert.equal(count(), created + updated);
    assert.equal(await db.playlistVideo.count(), size + 1);
    await new Promise((r) => setTimeout(r, 8));
    clearInterval(timer);
    console.log(
      size,
      ...[
        create,
        sort,
        increment,
        created,
        updated,
        (process.memoryUsage().rss - memory) / 1048576,
        lag,
      ].map((v) => v.toFixed(2))
    );
    ledger.close();
    await db.$disconnect();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
