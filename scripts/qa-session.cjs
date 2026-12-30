// Only generated media and an isolated --user-data-dir. Dialog selections are supplied by the test.
const { _electron } = require('playwright-core');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const assert = require('node:assert/strict'),
  cp = require('node:child_process');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-QA-'));
const user = path.join(root, 'Data परीक्षण'),
  media = path.join(root, 'Media films'),
  nested = path.join(media, 'अध्याय #1');
const executablePath = path.resolve(process.argv[2] || path.join(require('./release-path.cjs'),'win-unpacked/LocalFlix.exe'));
const ffmpeg = path.resolve('node_modules/ffmpeg-static/ffmpeg.exe');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let app,
  page,
  errors = [];
const api = (method, ...args) =>
  page.evaluate(([m, params]) => window.api[m](...params), [method, args]);
const mem = () =>
  app.evaluate(({ app }) =>
    app
      .getAppMetrics()
      .map((p) => ({ type: p.type, kb: p.memory.workingSetSize, cpu: p.cpu.percentCPUUsage }))
  );
async function launch() {
  const start = Date.now();
  app = await _electron.launch({
    executablePath,
    cwd: root,
    args: ['--user-data-dir=' + user],
    env: {
      ...process.env,
      PATH: process.env.SystemRoot + '\\System32',
      VITE_DEV_SERVER_URL: 'http://127.0.0.1:1',
    },
    timeout: 30000,
  });
  app.process().stderr.on('data', (chunk) => {
    if (/worker|error|prisma/i.test(chunk)) console.warn(String(chunk).slice(0, 400));
  });
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), user);
  for (let i = 0; i < 120 && !app.windows().some((p) => p.url().startsWith('file:')); i++)
    await delay(100);
  page = app.windows().find((p) => p.url().startsWith('file:'));
  assert(page);
  if (process.env.LOCALFLIX_QA_HIDE === '1') {
    const win = await app.browserWindow(page);
    await win.evaluate(window => {
      window.webContents.setBackgroundThrottling(false);
      window.hide();
    });
  }
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.getByText('Study', { exact: true }).first().waitFor({timeout:30000});
  console.log('launch to profiles ms', Date.now() - start);
  assert.equal(await api('ping'), 'pong');
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  assert(fs.existsSync(path.join(user, 'database.db')));
}
async function close() {
  const start = Date.now();
  await app.close();
  app = null;
  console.log('close ms', Date.now() - start);
}
async function pick(folder) {
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, folder);
}
async function choose(folder) {
  await pick(folder);
  assert.equal(await api('selectFolder'), folder);
  return api('createFolder', folder);
}
async function preparePlaylist() {
  const session = module.exports;
  fs.mkdirSync(user);
  fs.mkdirSync(nested, { recursive: true });
  const primary = path.join(nested, 'Lecture 1.mp4');
  cp.execFileSync(
    ffmpeg,
    [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=256x144:rate=6',
      '-t',
      '150',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      '-threads',
      '1',
      '-movflags',
      '+faststart',
      primary,
    ],
    { windowsHide: true }
  );
  fs.copyFileSync(primary, path.join(media, 'Lecture 2.mp4'));
  const size = fs.statSync(primary).size;
  await launch();
  const original = await api('getActiveProfile');
  assert.equal((await api('getProfiles')).length, 2);
  await api('updateSettings', {
    onboardingCompleted: true,
    closeAction: 'exit',
    volume: 0.55,
    dontShowQuickStart: true,
  });
  await session.page.reload();
  await delay(1800);
  console.log('idle', await mem());
  const folder = await choose(media);
  assert.equal((await api('validateFolder', media)).valid, true);
  assert.equal((await api('createFolder', media)).id, folder.id);
  const start = Date.now();
  const result = await api('scanFolder', media);
  console.log('scan', result, Date.now() - start, await api('getScanStatus'));
  assert.equal(result.count, 2);
  const videos = await api('getLibrary');
  const item = videos.find((v) => v.filePath === primary);
  assert.equal(item.codec, 'h264');
  assert(item.duration >= 149 && item.resolution === '144p');
  assert(item.thumbnail && fs.statSync(item.thumbnail).size > 0);
  assert(
    await session.page.evaluate(async (file) => {
      const img = new Image();
      img.src = 'media://artwork/?path=' + encodeURIComponent(file);
      await img.decode();
      return img.width === 480;
    }, item.thumbnail)
  );
  const repeat = Date.now();
  assert.equal((await api('rescanFolder', folder.id)).success, true);
  console.log('rescan ms', Date.now() - repeat);
  assert.equal((await api('getScanStatus')).dbWritesCount, 0);
  const url = await api('streamUrl', item.id);
  for (const [range, status] of [
    ['bytes=5-22', 206],
    ['bytes=-16', 206],
    ['bytes=9-2', 416],
  ]) {
    const res = await fetch(url, { headers: { Range: range } });
    assert.equal(res.status, status);
    if (status === 206)
      assert.equal((await res.arrayBuffer()).byteLength, range.includes('5-') ? 18 : 16);
  }
  const list = await api('createPlaylist', { name: 'Study set' });
  await api('addVideosToPlaylist', { playlistId: list.id, videoIds: videos.map((v) => v.id) });
  return { original, item, folder, videos, primary, size, list };
}
module.exports = {
  preparePlaylist,
  root,
  user,
  media,
  nested,
  ffmpeg,
  launch,
  close,
  choose,
  pick,
  api,
  mem,
  delay,
  errors,
  get electronApp() {return app;},
  get page() {
    return page;
  },
  run(main) {
    return main()
      .catch(async (error) => {
        console.error(error, errors);
        if (page && !page.isClosed()) {
          console.error((await page.locator('body').innerText()).slice(-550));
          await page.screenshot({ path: path.join(root, 'failure.png') });
        }
        process.exitCode = 1;
      })
      .finally(async () => {
        console.log('Test directory', root);
        if (app) await close();
      });
  },
};
