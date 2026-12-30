'use strict';
// Low bitrate, hour-long clock. Never use a personal library as the test fixture.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const s = require('./qa-session.cjs');
const { api, delay } = s;
s.run(async () => {
  fs.mkdirSync(s.media);
  const file = path.join(s.media, 'Lecture 1.mp4');
  cp.execFileSync(
    s.ffmpeg,
    [
      '-nostdin',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=240x136:rate=3',
      '-t',
      '3720',
      '-threads',
      '1',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '31',
      '-movflags',
      '+faststart',
      file,
    ],
    { windowsHide: true, timeout: 120000 }
  );
  await s.launch();
  const p = s.page;
  p.setDefaultTimeout(40000);
  await api('updateSettings', {
    onboardingCompleted: true,
    dontShowQuickStart: true,
    closeAction: 'exit',
  });
  await p.reload();
  await p.getByText('Study', { exact: true }).first().click();
  await p.locator('aside').waitFor();
  const folder = await s.choose(s.media);
  await api('toggleFolderWatcher', folder.id, false);
  assert.equal((await api('scanFolder', s.media)).count, 1);
  const [item] = await api('getLibrary');
  const list = await api('createPlaylist', { name: 'Long playback' });
  await api('addVideosToPlaylist', { playlistId: list.id, videoIds: [item.id] });
  await p.evaluate(() => (location.hash = '/playlists'));
  await p.getByText('Long playback', { exact: true }).first().click();
  await p.getByText('Start Learning', { exact: true }).first().click();
  await p.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
  // The splash can restore the main window after QA initially hides it.
  // Keep the active test separate from any keyboard or mouse work on this desktop.
  const win = await s.electronApp.browserWindow(p);
  await win.evaluate((w) => {
    w.webContents.setBackgroundThrottling(false);
    w.hide();
  });
  assert(!(await win.evaluate((w) => w.isVisible())));
  p.on('console', (msg) => {
    if (msg.text().startsWith('SOAK-EVENT ')) console.log(msg.text());
  });
  p.on('crash', () => console.log('SOAK-EVENT renderer terminated'));
  p.on('requestfailed', (r) => console.log('SOAK-EVENT request failure', r.failure()?.errorText));
  await p.locator('video[data-localflix-player]').evaluate((v) => {
    const record = (e) =>
      console.log(
        'SOAK-EVENT ' +
          JSON.stringify({
            type: e.type,
            sinceStart: performance.now(),
            time: v.currentTime,
            duration: v.duration,
            paused: v.paused,
            ended: v.ended,
            error: v.error?.code,
            playbackRate: v.playbackRate,
            buffered: v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0,
          })
      );
    for (const type of [
      'pause',
      'play',
      'ended',
      'error',
      'ratechange',
      'waiting',
      'stalled',
      'seeking',
      'seeked',
      'emptied',
    ])
      v.addEventListener(type, record);
    for (const type of ['pointerdown', 'keydown', 'visibilitychange'])
      document.addEventListener(type, record, true);
  });
  const start = Date.now();
  let last = -1;
  for (let minute = 0; minute <= 60; minute++) {
    await delay(Math.max(0, start + minute * 60000 - Date.now()));
    const status = await p.locator('video[data-localflix-player]').evaluate((v) => {
      const frames = v.getVideoPlaybackQuality();
      return {
        time: v.currentTime,
        paused: v.paused,
        decoded: frames.totalVideoFrames,
        dropped: frames.droppedVideoFrames,
      };
    });
    const memory = await s.mem();
    const history = await api('getProgress', item.id);
    const sample = {
      minute,
      ms: Date.now() - start,
      ...status,
      mb: memory.reduce((sum, v) => sum + v.kb, 0) / 1024,
      cpu: memory.reduce((sum, v) => sum + v.cpu, 0),
      processes: memory.length,
      saved: history?.lastPosition,
    };
    console.log('SAMPLE', JSON.stringify(sample));
    assert(!status.paused && status.time > last, 'Playback stalled or unexpectedly reset');
    last = status.time;
  }
  assert(last >= 3540, 'Playback ran too slowly');
  assert.deepEqual(s.errors, []);
  console.log('One-hour playback passed');
});
