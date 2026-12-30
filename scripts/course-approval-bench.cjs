'use strict';
// Run with node --expose-gc scripts/course-approval-bench.cjs from the repository root.
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  assert = require('node:assert/strict'),
  ts = require('typescript'),
  { PrismaClient } = require('@prisma/client');
require.extensions['.ts'] = (m, f) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(f, 'utf8'), {
      compilerOptions: { module: 1, target: 9, esModuleInterop: true },
    }).outputText,
    f
  );
const { initializeStorage } = require('../src/main/storage.ts'),
  { StudyPlaylists } = require('../src/main/services/study-playlists.ts'),
  { parseTable, sourceFrom, autoFields, revision } = require('../src/shared/course-import.ts'),
  { planCourse, resolveCourse } = require('../src/shared/course-match.ts'),
  { stage } = require('../src/shared/course-approval.ts');
const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'LF-import-bench-')), 'bench.db');
initializeStorage(file, 'prisma/runtime.sql');
const db = new PrismaClient({ datasourceUrl: 'file:' + file }),
  sync = new StudyPlaylists(db, (p) => p.name === 'Study');
const heap = () => process.memoryUsage().heapUsed / 1048576,
  t = () => performance.now();
(async () => {
  await db.profile.create({ data: { id: 's', name: 'Study' } });
  for (const n of [10, 100, 500, 1000, 2500, 5000]) {
    const pid = 'c' + n,
      v = Array.from({ length: n }, (_, i) => ({
        id: pid + '-' + i,
        profileId: 's',
        title: 'Lecture ' + (i + 1) + ' Sorting data with graphs',
        filePath: path.join(
          os.tmpdir(),
          pid,
          'Lecture ' + (i + 1) + ' Sorting data with graphs.mp4'
        ),
      }));
    const ids = v.map((v) => v.id),
      allowed = new Set(ids),
      json = JSON.stringify(
        v.map((v, i) => ({ position: n - i, title: v.title + (i ? '' : ' tutorial') }))
      );
    await db.playlist.create({ data: { id: pid, name: pid, profileId: 's' } });
    await db.video.createMany({ data: v });
    await db.playlistVideo.createMany({
      data: ids.map((videoId, order) => ({ videoId, order, playlistId: pid })),
    });
    global.gc?.();
    const m = heap(),
      t0 = t(),
      table = parseTable('course.json', json),
      source = sourceFrom(table, autoFields(table.headers)),
      t1 = t();
    const plan = planCourse(source, v),
      rows = resolveCourse(source.entries, plan, allowed),
      t2 = t();
    assert.equal(rows.filter((r) => r.local).length, n - 1);
    const decisions = stage(rows, plan, allowed, new Map([[n - 1, ids[0]]]), true);
    const t3 = t(),
      mm = heap();
    const ret = await sync.sequence('s', {
      playlistId: pid,
      action: 'source',
      expected: revision(null, ids),
      source: { ...source, entries: decisions },
      comparison: { format: 'JSON', before: ids, unavailable: [] },
    });
    const t4 = t();
    assert.equal(JSON.parse(ret).source.entries.filter((e) => e.local).length, n);
    console.log(
      'size/parse/match/stage/heapMiB/transaction',
      n,
      ...[t1 - t0, t2 - t1, t3 - t2, mm - m, t4 - t3].map((x) => x.toFixed(2))
    );
  }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
