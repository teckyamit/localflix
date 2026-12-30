'use strict';
// Keyboard and player-state checks on the disposable, silent two-lesson library.
const s = require('./qa-session.cjs');
const assert = require('node:assert/strict');
s.run(async () => {
  const { videos } = await s.preparePlaylist();
  const p = s.page;
  p.setDefaultTimeout(15000);
  const win = await s.electronApp.browserWindow(p);
  await win.evaluate((w) => {
    w.showInactive();
    w.maximize();
  });
  await s.delay(950);
  assert(await win.evaluate((w) => w.isMaximized()), 'Window failed to maximize');
  await win.evaluate((w) => w.unmaximize());
  await s.delay(900);
  await win.evaluate((w) => w.minimize());
  await s.delay(850);
  assert(await win.evaluate((w) => w.isMinimized()), 'Window failed to minimize');
  await win.evaluate((w) => w.restore());
  await s.delay(950);
  assert(await win.evaluate((w) => !w.isMaximized() && !w.isMinimized()));
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
  ]) {
    await win.evaluate((w, [width, height]) => w.setContentSize(width, height), [width, height]);
    await s.delay(750);
    const size = await win.evaluate((w) => [w.getContentSize(), w.webContents.getZoomFactor()]);
    const viewport = await p.evaluate(() => [innerWidth, innerHeight]);
    console.log('Resize', width, height, size, viewport);
    assert(Math.abs(size[0][0] - width) <= 2);
    assert.equal(Math.round(viewport[0] * size[1]), size[0][0]);
    assert.equal(Math.round(viewport[1] * size[1]), size[0][1]);
  }
  await p.getByText('Study', { exact: true }).first().click();
  await p.locator('aside').waitFor();
  await p.evaluate(() => (location.hash = '/playlists'));
  await p.getByText('Study set', { exact: true }).first().click();
  await p.getByText('Start Learning', { exact: true }).first().click();
  const v = p.locator('video[data-localflix-player]');
  const status = async () =>
    v.evaluate((v) => ({
      time: v.currentTime,
      paused: v.paused,
      muted: v.muted,
      volume: v.volume,
      rate: v.playbackRate,
      url: v.currentSrc,
    }));
  const press = async (k) => {
    await p.keyboard.press(k);
    await s.delay(235);
  };
  await p.waitForFunction(() => document.querySelector('video')?.currentTime > 0.5);
  const initial = await status();
  assert(initial.url.includes(videos[0].id));
  await press('k');
  assert((await status()).paused);
  await press('ArrowRight');
  const moved = await status();
  assert(moved.time >= initial.time + 9);
  await press('ArrowLeft');
  assert((await status()).time <= moved.time - 9);
  for (let i = 0; i < 5; i++) await p.keyboard.press('l');
  await s.delay(900);
  const settled = await status();
  console.log('Pause and rapid seek position', settled.time);
  assert(settled.time >= 10 && settled.time < 70 && settled.paused);
  await press('m');
  assert.notEqual((await status()).muted, initial.muted);
  await press('m');
  assert.equal((await status()).muted, initial.muted);
  await press('ArrowDown');
  assert((await status()).volume < initial.volume);
  await press('ArrowUp');
  assert(Math.abs((await status()).volume - initial.volume) < 0.01);
  await p.mouse.move(430, 475, { steps: 8 });
  await p.getByTitle('Playback speed', { exact: true }).click();
  await p.getByRole('button', { name: '1.5x', exact: true }).click();
  assert.equal((await status()).rate, 1.5);
  await press('k');
  await p.waitForFunction(
    (t) => document.querySelector('video').currentTime > t + 0.5,
    settled.time
  );
  console.log('Seek, mute, volume, speed and resume passed');
  const el = p.getByTitle(/^A-B Loop/);
  await press('a');
  assert.equal((await el.innerText()).trim(), 'A SET');
  const mark = await status();
  await s.delay(1700);
  const end = await status();
  await press('a');
  assert.equal((await el.innerText()).trim(), 'A-B ACTIVE');
  await p.waitForFunction((t) => document.querySelector('video').currentTime < t - 0.3, end.time, {
    timeout: 4500,
  });
  await press('a');
  assert.equal((await el.innerText()).trim(), 'A-B LOOP');
  console.log('A-B returned to range', mark.time, end.time);
  await press('n');
  await p
    .getByText(/Lesson Notes \(/)
    .first()
    .waitFor({ state: 'visible' });
  await p.mouse.move(540, 400, { steps: 8 });
  await p.getByTitle(/^Toggle Study Focus Mode/).click();
  await press('Control+Shift+a');
  await p.getByText('Audio Mode Enabled', { exact: true }).first().waitFor();
  await press('Control+Shift+a');
  await p.getByText('Video Mode Enabled', { exact: true }).first().waitFor();
  await press('Control+Shift+m');
  await p.getByTitle('Expand to Full View (Double Click)').waitFor();
  await press('Control+Shift+m');
  await p.getByTitle('Playback speed', { exact: true }).waitFor();
  assert.equal((await status()).url, initial.url);
  console.log('Study focus, audio display and mini mode passed');
  await press('f');
  await p.waitForFunction(() => !!document.fullscreenElement);
  await press('f');
  await p.waitForFunction(() => !document.fullscreenElement);
  assert.equal((await status()).url, initial.url);
  assert(!(await status()).paused);
  console.log('Fullscreen round trip passed');
  assert.deepEqual(s.errors, []);
});
