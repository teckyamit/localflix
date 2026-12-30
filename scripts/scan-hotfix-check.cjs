const s = require('./qa-session.cjs'),
  fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict'),
  sharp = require('sharp');
const { api, delay, root, media } = s;
const baseline = process.env.LOCALFLIX_RELEASE_DIR.endsWith('-preview');
const until = async (f, ms = 180000) => {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (await f()) return;
    await delay(100);
  }
  throw Error('Timed out ' + f);
};
const dir = (name) => path.join(media, name);
const clip = path.join(root, 'clip.mp4');
function add(name, n) {
  fs.mkdirSync(dir(name), { recursive: true });
  fs.copyFileSync(clip, path.join(dir(name), 'Lecture ' + n + '.mp4'), fs.constants.COPYFILE_EXCL);
}
const sources = async () =>
  (await api('getPlaylists')).map((p) => [p.name, p.id, p.videos.map((v) => v.videoId)]);
async function images() {
  const entries = await api('getLibrary');
  const manifest = {};
  for (const x of entries) {
    assert(x.thumbnail && x.thumbnail.startsWith(s.user));
    const data = fs.readFileSync(x.thumbnail);
    const stat = fs.statSync(x.thumbnail, { bigint: true });
    assert.equal((await sharp(data).metadata()).width, 480);
    manifest[x.id] = [
      x.thumbnail,
      String(stat.mtimeNs),
      require('crypto').createHash('sha256').update(data).digest('hex'),
    ];
  }
  return manifest;
}
const jobs = () => s.electronApp.evaluate(() => globalThis.scanJobs.splice(0));
const report = async (label, t) => {
  const calls = await jobs(),
    net = calls.filter((x) => x.includes('Networking'));
  const status = await api('getScanStatus');
  console.log(
    label,
    JSON.stringify({
      ms: Date.now() - t,
      ffmpeg: calls.length,
      networking: net.length,
      distinct: new Set(calls).size,
      found: status.videosFound,
      hits: status.cacheHits,
      queued: status.thumbnailsQueued,
      generated: status.thumbnailsGenerated,
      failed: status.thumbnailsFailed,
      skipped: status.thumbnailsSkipped,
      metrics: await api('getThumbnailMetrics'),
    })
  );
  return calls;
};
s.run(async () => {
  console.log('QA root', root);
  cp.execFileSync(
    s.ffmpeg,
    [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=256x144:rate=5',
      '-t',
      '3',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      clip,
    ],
    { windowsHide: true }
  );
  for (const [name, count] of [
    ['DBMS', 111],
    ['Data Analyst', 2],
    ['Networking', 59],
  ])
    for (let i = 1; i <= count; i++) add(name, i);
  await s.launch();
  const p = s.page;
  await s.electronApp.evaluate(() => {
    // Observe real thumbnail child process starts, including retries and requests outside the scanner.
    const proto = process.getBuiltinModule('child_process').ChildProcess.prototype;
    const original = proto.spawn;
    globalThis.scanJobs = [];
    proto.spawn = function (options) {
      const result = original.apply(this, arguments);
      if (/ffmpeg\.exe$/i.test(options.file) && options.args.includes('-i'))
        globalThis.scanJobs.push(options.args[options.args.indexOf('-i') + 1]);
      return result;
    };
  });
  await api('updateSettings', {
    onboardingCompleted: true,
    closeAction: 'exit',
    dontShowQuickStart: true,
  });
  await p.reload();
  await p.getByText('Study', { exact: true }).first().click();
  await p.locator('aside').waitFor();
  await p.evaluate(() => (location.hash = '/library'));
  await p.getByText('Add Folder Target', { exact: true }).first().waitFor();
  for (const name of ['DBMS', 'Data Analyst']) {
    const f = await s.choose(dir(name));
    await api('toggleFolderWatcher', f.id, false);
    const start = Date.now();
    assert((await api('scanFolder', f.path)).success);
    const calls = await report(name, start);
    assert(calls.length);
  }
  await p.reload();
  await delay(1200);
  if (
    (await p.getByText('Study', { exact: true }).first().isVisible()) &&
    !(await p.locator('aside').count())
  )
    await p.getByText('Study', { exact: true }).first().click();
  await p.evaluate(() => (location.hash = '/library'));
  await p.locator('main').getByTitle('DBMS', { exact: true }).first().waitFor();
  await p.setViewportSize({ width: 1366, height: 768 });
  const original = await images(),
    lists = await sources();
  assert.equal(Object.keys(original).length, 113);
  await s.pick(dir('Networking'));
  await jobs();
  const t = Date.now();
  await p.getByText('Add Folder Target', { exact: true }).first().click();
  const status = () => api('getScanStatus');
  await until(async () => (await status()).status === 'GENERATING_THUMBNAILS');
  const early = await sources();
  console.log(
    'during',
    early.map((x) => [x[0], x[2].length])
  );
  await delay(400);
  const card = async (name) =>
    p.locator('main').getByTitle(name, { exact: true }).first().locator('../../../..').innerText();
  const body = await card('DBMS');
  console.log('DBMS during', body.replaceAll('\n', ' ').slice(-134));
  console.log('Help rect', await p.locator('[data-tour="shortcuts-trigger"]').boundingBox());
  await p.screenshot({ path: path.join(root, 'during.png') });
  if (!baseline) {
    const sidebar = p
      .locator('aside')
      .getByText('Networking', { exact: true })
      .first()
      .locator('..');
    await until(async () => /59/i.test(await sidebar.innerText()), 4500);
    console.log('sidebar', await sidebar.innerText(), 'active', await card('Networking'));
    assert.match(body, /111 files/);
    assert.match(body, /idle/i);
    assert.match(await card('Data Analyst'), /\b2 files/);
    assert.equal(early.find((x) => x[0] === 'Networking')[2].length, 59);
  }
  await until(async () => (await status()).status === 'COMPLETED');
  const cold = await report('cold59', t);
  const f = (await api('getFolders')).find((f) => f.name === 'Networking');
  await api('toggleFolderWatcher', f.id, false);
  const compare = async (manifest) => {
    const now = await images();
    for (const [id, stamp] of Object.entries(manifest)) assert.deepEqual(now[id], stamp);
    return now;
  };
  const all = await compare(original);
  assert.equal(Object.keys(all).length, 172);
  const check = async (n) => {
    const after = await sources();
    for (const entry of lists)
      assert.deepEqual(
        after.find((x) => x[1] === entry[1]),
        entry
      );
    assert.equal(after.find((x) => x[0] === 'Networking')[2].length, n);
    assert.equal((await api('getLibrary')).length, 113 + n);
    const folder = (await api('getFolders')).find((x) => x.id === f.id);
    assert.equal(folder.totalFiles, n);
  };
  await check(59);
  console.log('Validated hashes, timestamps and IDs', Object.keys(original).length);
  const scan = async (label) => {
    const t = Date.now();
    assert((await api('rescanFolder', f.id)).success);
    return report(label, t);
  };
  const warm = await scan('warm59');
  await compare(all);
  await check(59);
  add('Networking', 60);
  const one = await scan('append60');
  await compare(all);
  await check(60);
  if (!baseline) {
    assert.equal(cold.filter((x) => !x.includes('Networking')).length, 0);
    assert.equal(cold.length, 59);
    assert.equal(warm.length, 0);
    assert.equal(one.length, 1);
  }
  await p.screenshot({ path: path.join(root, 'final.png') });
  if (!baseline) {
    const target = (await api('getLibrary')).find(
      (v) => v.filePath === path.join(dir('Networking'), 'Lecture 60.mp4')
    );
    assert(target.thumbnail.startsWith(s.user));
    for (const kind of ['missing', 'invalid', 'changed']) {
      if (kind === 'missing') fs.renameSync(target.thumbnail, target.thumbnail + '.missing');
      if (kind === 'invalid') fs.writeFileSync(target.thumbnail, 'corrupt image');
      if (kind === 'changed') fs.appendFileSync(target.filePath, Buffer.alloc(128));
      const calls = await scan(kind);
      assert.deepEqual(calls, [target.filePath]);
      await compare(all);
      await check(60);
    }
  }
  assert.deepEqual(s.errors, []);
  console.log('fixture passed');
});
