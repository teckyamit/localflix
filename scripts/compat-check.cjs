const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const { _electron } = require('playwright-core');
const { DatabaseSync } = require('node:sqlite');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-Compat-'));
const user = path.join(root, 'data');
const media = path.join(root, 'Generated codecs');
fs.mkdirSync(user);
fs.mkdirSync(media);

const exe = path.resolve(
  process.env.LOCALFLIX_EXE || path.join(require('./release-path.cjs'), 'win-unpacked/LocalFlix.exe')
);
const ffmpeg = path.resolve('node_modules/ffmpeg-static/ffmpeg.exe');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const specs = [
  { name: 'mpeg4_part2.avi', expected: 'transcode', args: ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=12', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '8', '-c:v', 'mpeg4', '-q:v', '5', '-c:a', 'mp3'] },
  { name: 'flash_video.flv', expected: 'transcode', args: ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=12', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=22050', '-t', '8', '-c:v', 'flv1', '-c:a', 'mp3'] },
  { name: 'windows_media.wmv', expected: 'transcode', args: ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=12', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '8', '-c:v', 'wmv2', '-c:a', 'wmav2'] },
  { name: 'mpeg1.mpg', expected: 'transcode', args: ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '8', '-c:v', 'mpeg1video', '-c:a', 'mp2'] },
  { name: 'mpeg2.mpeg', expected: 'transcode', args: ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '8', '-c:v', 'mpeg2video', '-c:a', 'mp2'] },
  { name: 'h264_ts.ts', expected: 'remux', args: ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '8', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-g', '25', '-c:a', 'aac'] },
];

for (const spec of specs) {
  cp.execFileSync(ffmpeg, ['-y', '-v', 'error', ...spec.args, path.join(media, spec.name)], { windowsHide: true });
}
fs.writeFileSync(path.join(media, 'corrupt.mp4'), Buffer.from('not-a-valid-mp4-container-payload'));

async function run() {
  const env = { ...process.env, PATH: process.env.SystemRoot + '\\System32', VITE_DEV_SERVER_URL: 'http://127.0.0.1:1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch({
    executablePath: exe,
    cwd: root,
    args: ['--user-data-dir=' + user],
    env,
    timeout: 30000,
  });
  let page;
  try {
    for (let i = 0; i < 200 && !page; i++) {
      page = app.windows().find((p) => p.url().startsWith('file:'));
      if (!page) await delay(150);
    }
    assert(page, 'Main page not found');
    const win = await app.browserWindow(page);
    await win.evaluate((w) => {
      w.webContents.setBackgroundThrottling(false);
      w.hide();
    });
    await page.getByText('Entertainment', { exact: true }).first().waitFor({ timeout: 15000 });
    await page.evaluate(async () => {
      await window.api.updateSettings({ dontShowQuickStart: true, closeAction: 'exit', onboardingCompleted: true });
    });
    // Wait for Entertainment profile and click through UI like a real user
    await page.getByText('Entertainment', { exact: true }).first().evaluate((el) => el.click());
    await page.locator('aside').waitFor({ timeout: 15000 });
    await delay(500);
    const active = await page.evaluate(() => window.api.getActiveProfile());
    assert(active && active.kind === 'entertainment', 'Entertainment profile not active');
    const ent = active;

    const dbPath = path.join(user, 'database.db');
    const db = new DatabaseSync(dbPath);
    db.prepare(
      "INSERT INTO Folder(id,profileId,path,name,updatedAt) VALUES('compat-test',?,?,'Compat',CURRENT_TIMESTAMP)"
    ).run(ent.id, media);
    db.close();

    const scanRes = await page.evaluate(() => window.api.rescanFolder('compat-test'));
    assert(scanRes.success, 'Folder scan failed');
    const items = await page.evaluate(() => window.api.getLibrary());
    assert(items.length >= specs.length + 1, `Expected >= ${specs.length + 1} items, got ${items.length}`);

    const results = [];
    for (const spec of specs) {
      const item = items.find((v) => v.filePath.endsWith(spec.name));
      assert(item, 'Missing catalog entry for ' + spec.name);
      const probe = await page.evaluate(async (id) => {
        const active = await window.api.getActiveProfile();
        const res = await fetch(window.api.streamUrl(id).replace('/stream/', '/probe/'));
        return { ok: res.ok, status: res.status, activeId: active?.id, body: await res.text() };
      }, item.id);
      assert(probe.ok, 'Probe failed for ' + spec.name + ': ' + JSON.stringify(probe));
      const parsedProbe = JSON.parse(probe.body);
      assert.equal(parsedProbe.mode, spec.expected, `${spec.name}: expected ${spec.expected}, got ${parsedProbe.mode}`);

      const play0 = await page.evaluate(async (id) => {
        const el = document.createElement('video');
        el.muted = true;
        el.src = window.api.streamUrl(id, { compat: true, start: 0 });
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('timeout')), 12000);
          el.oncanplay = () => { clearTimeout(timer); resolve(); };
          el.onerror = () => { clearTimeout(timer); reject(new Error('error ' + el.error?.code + ' ' + el.error?.message)); };
        });
        await el.play();
        await new Promise((r) => setTimeout(r, 400));
        const info = { w: el.videoWidth, h: el.videoHeight, t: el.currentTime };
        el.pause();
        el.removeAttribute('src');
        el.load();
        return info;
      }, item.id);
      assert(play0.w === 320 && play0.h === 180 && play0.t > 0.05, `${spec.name} start=0 failed: ${JSON.stringify(play0)}`);

      const play2 = await page.evaluate(async ([id, name]) => {
        const el = document.createElement('video');
        el.muted = true;
        el.src = window.api.streamUrl(id, { compat: true, start: 2.0 });
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(name + ' timeout')), 12000);
          el.oncanplay = () => { clearTimeout(timer); resolve(); };
          el.onerror = () => { clearTimeout(timer); reject(new Error(name + ' error ' + el.error?.code)); };
        });
        try {
          await el.play();
        } catch (err) {
          throw new Error(name + ' play2 err: ' + err.message + ' state=' + JSON.stringify({ rs: el.readyState, t: el.currentTime, dur: el.duration, ended: el.ended, w: el.videoWidth, h: el.videoHeight }));
        }
        await new Promise((r) => setTimeout(r, 350));
        const info = { w: el.videoWidth, h: el.videoHeight, t: el.currentTime };
        el.pause();
        el.removeAttribute('src');
        el.load();
        return info;
      }, [item.id, spec.name]);
      assert(play2.w === 320 && play2.h === 180 && play2.t > 0.05, `${spec.name} start=2 failed: ${JSON.stringify(play2)}`);

      console.log('PASSED', spec.name, parsedProbe.mode, JSON.stringify({ play0, play2 }));
      results.push({ file: spec.name, mode: parsedProbe.mode, videoCodec: parsedProbe.videoCodec, start0: play0, start2: play2 });
    }

    const corruptItem = items.find((v) => v.filePath.endsWith('corrupt.mp4'));
    assert(corruptItem, 'Missing corrupt.mp4');
    const corruptProbe = await page.evaluate((id) => window.api.probePlayback(id), corruptItem.id);
    assert.equal(corruptProbe, null, 'corrupt.mp4 probe should return null');

    console.log(JSON.stringify({ status: 'PASS', results, corruptHandled: true }, null, 2));
  } finally {
    await app.close().catch(() => {});
    // Clean up temporary directory best effort
    try { fs.rmSync(root, { recursive: true, force: true }); } catch {}
  }
}

run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
