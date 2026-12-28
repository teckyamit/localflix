const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  cp = require('node:child_process');
const session = require('./qa-session.cjs');
const { root, user, media, nested, ffmpeg, launch, close, choose, api, mem, delay, errors } =
  session;
async function main() {
  fs.mkdirSync(user);
  fs.mkdirSync(nested, { recursive: true });
  const cases = {
    mp4: 'libx264',
    mkv: 'libx264',
    mov: 'libx264',
    webm: 'libvpx-vp9',
    avi: 'mpeg4',
    wmv: 'wmv2',
    m4v: 'libx264',
    flv: 'flv',
    mpg: 'mpeg1video',
    mpeg: 'mpeg2video',
    ts: 'libx264',
  };
  for (const [ext, codec] of Object.entries(cases)) {
    cp.execFileSync(
      ffmpeg,
      [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=160x90:rate=25',
        '-t',
        '2',
        '-threads',
        '1',
        '-c:v',
        codec,
        path.join(nested, 'Video.' + ext),
      ],
      { windowsHide: true }
    );
  }
  fs.writeFileSync(path.join(media, 'broken.mp4'), 'broken fixture');
  fs.symlinkSync(media, path.join(nested, 'loop'), 'junction');
  await launch();
  const f = await choose(media);
  const start = Date.now();
  let peak = 0;
  const interval = setInterval(async () => {
    const rss = (await mem()).reduce((sum, p) => sum + p.kb, 0);
    peak = Math.max(peak, rss);
  }, 250);
  try {
    assert.equal((await api('scanFolder', media)).count, 12);
  } finally {
    clearInterval(interval);
  }
  const stats = await api('getScanStatus');
  console.log(
    'Scan ms / peak KB / thumbnails / failed / lag ms',
    Date.now() - start,
    peak,
    stats.thumbnailsGenerated,
    stats.failedCount,
    stats.eventLoopLagMs
  );
  const videos = await api('getLibrary');
  for (const video of videos) {
    const decoded = await session.page.evaluate(
      (id) =>
        new Promise((resolve) => {
          const el = document.createElement('video');
          el.muted = true;
          const finish = (value) => {
            clearTimeout(timer);
            el.onplaying = el.onerror = null;
            el.pause();
            el.removeAttribute('src');
            el.load();
            resolve(value);
          };
          const timer = setTimeout(() => finish('timeout'), 4000);
          el.onplaying = () => finish('playing');
          el.onerror = () => finish('media error');
          el.src = window.api.streamUrl(id);
          el.play().catch(() => finish('rejected'));
        }),
      video.id
    );
    console.log(
      path.basename(video.filePath),
      video.codec,
      video.duration,
      !!video.thumbnail,
      decoded
    );
  }
  const stamp = Date.now();
  fs.copyFileSync(path.join(nested, 'Video.mp4'), path.join(media, 'New video.mp4'));
  for (let i = 0; i < 60 && (await api('getLibrary')).length < 13; i++) await delay(250);
  assert.equal((await api('getLibrary')).length, 13);
  console.log('watcher add ms', Date.now() - stamp);
  await api('toggleFolderWatcher', f.id, false);
  const empty = path.join(root, 'Empty');
  fs.mkdirSync(empty);
  await choose(empty);
  assert.equal((await api('scanFolder', empty)).count, 0);
  const profile = await api('createProfile', { name: 'Benchmark' });
  await api('setActiveProfile', profile.id);
  await close();
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(path.join(user, 'database.db'));
  const insert = db.prepare(
    'INSERT INTO Video(id,profileId,title,filePath,thumbnail,duration) VALUES (?,?,?,?,?,300)'
  );
  let last = 0;
  for (const n of [100, 1000, 5000, 10000]) {
    db.exec('BEGIN');
    for (let i = last; i < n; i++)
      insert.run('s' + i, profile.id, 'Synthetic chapter ' + i, 'test' + i + '.mp4', 'fixture');
    db.exec('COMMIT');
    last = n;
    await launch();
    let start = Date.now();
    assert.equal(
      await session.page.evaluate(async () => (await window.api.getLibrary()).length),
      n
    );
    const library = Date.now() - start;
    start = Date.now();
    const indexed = await api('rebuildSearchIndex');
    const build = Date.now() - start;
    start = Date.now();
    const found = await session.page.evaluate(
      async () => (await window.api.universalSearch('chapter')).totalResults
    );
    console.log({ n, library, build, indexed, queryMs: Date.now() - start, found });
    await close();
  }
  db.close();
}
session.run(main);
