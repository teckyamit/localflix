const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const assert = require('node:assert/strict'),
  cp = require('node:child_process');
const { chromium } = require('playwright-core');
const { DatabaseSync } = require('node:sqlite');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-Portable-'));
const user = path.join(root, 'data'),
  media = path.join(root, 'Generated videos');
fs.mkdirSync(user);
fs.mkdirSync(media);
const releaseDir = path.resolve(require('./release-path.cjs'));
const pkgVersion = require('../package.json').version;
const versionedExe = path.join(releaseDir, `LocalFlix-Portable-${pkgVersion}-x64.exe`);
const exe = fs.existsSync(versionedExe) ? versionedExe : path.join(releaseDir, 'LocalFlix Portable.exe');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fixture = path.join(media, 'Film.mp4');
cp.execFileSync(
  path.resolve('node_modules/ffmpeg-static/ffmpeg.exe'),
  [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=320x180:rate=12',
    '-t',
    '15',
    '-threads',
    '1',
    '-c:v',
    'libx264',
    fixture,
  ],
  { windowsHide: true }
);
async function run() {
  const start = Date.now();
  const child = cp.spawn(exe, ['--user-data-dir=' + user, '--remote-debugging-port=0'], {
    cwd: root,
    env: { ...process.env, TMP: root, TEMP: root, PATH: process.env.SystemRoot + '\\System32' },
    windowsHide: true,
  });
  const portFile = path.join(user, 'DevToolsActivePort');
  for (let i = 0; i < 600 && !fs.existsSync(portFile) && child.exitCode === null; i++)
    await delay(200);
  assert(fs.existsSync(portFile), 'Portable did not open a temporary profile');
  const port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
  const browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
  let page;
  try {
    for (let i = 0; i < 200 && !page; i++) {
      page = browser
        .contexts()[0]
        .pages()
        .find((p) => p.url().startsWith('file:'));
      if (!page) await delay(150);
    }
    assert(page);
    await page.getByText('Study', { exact: true }).first().waitFor({ timeout: 15000 });
    assert.equal(await page.evaluate(() => window.api.ping()), 'pong');
    console.log('Portable profile screen ms', Date.now() - start);
    const file = path.join(user, 'database.db');
    assert(fs.existsSync(file));
    const db = new DatabaseSync(file);
    db.prepare(
      "INSERT INTO Folder(id,profileId,path,name,updatedAt) SELECT 'test',activeProfileId,?,'Sample',CURRENT_TIMESTAMP FROM Settings WHERE id='global_settings'"
    ).run(media);
    db.close();
    const result = await page.evaluate(() => window.api.rescanFolder('test'));
    assert.equal(result.count, 1);
    const video = await page.evaluate(async () => (await window.api.getLibrary())[0]);
    assert.equal(video.filePath, fixture);
    assert.equal(video.codec, 'h264');
    assert(fs.statSync(video.thumbnail).size > 0);
    const position = await page.evaluate(async (id) => {
      const el = document.createElement('video');
      el.muted = true;
      el.src = window.api.streamUrl(id);
      await el.play();
      await new Promise((resolve) => {
        el.onseeked = resolve;
        el.currentTime = 7;
      });
      el.pause();
      return el.currentTime;
    }, video.id);
    assert(position >= 7);
    console.log('Portable metadata, thumbnail, playback and seek passed');
  } finally {
    if (page)
      await page
        .evaluate(() => {
          void window.api.exitApp();
        })
        .catch((error) => console.warn(error.message));
    await browser.close();
    for (let i = 0; i < 150 && child.exitCode === null; i++) await delay(100);
    assert.equal(child.exitCode, 0, 'Portable host did not exit normally');
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
