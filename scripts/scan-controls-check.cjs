const s = require('./qa-session.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
s.run(async () => {
  const { api } = s;
  const { folder, primary } = await s.preparePlaylist();
  const p = s.page;
  if (process.env.LOCALFLIX_LAYOUT_ONLY === '1') {
    await api('toggleFolderWatcher', folder.id, false);
    await p.getByText('Study', { exact: true }).first().click();
    await p.locator('aside').waitFor();
    await p.evaluate(() => (location.hash = '/library'));
    await p.getByText('Add Folder Target', { exact: true }).first().waitFor();
    await controls(p, folder, primary);
    assert.deepEqual(s.errors, []);
    console.log('Layout passed');
    return;
  }
  const linked = async () => (await api('getPlaylists')).find((p) => p.studySource);
  const source = await linked();
  await api('toggleFolderWatcher', folder.id, false);
  await p.getByText('Study', { exact: true }).first().click();
  await p.locator('aside').getByText(source.name, { exact: true }).click();
  await p.getByText('Start Learning', { exact: true }).first().click();
  await p.waitForFunction(() => document.querySelector('video')?.currentTime > 0.2);
  const video = p.locator('video');
  const snapshot = await video.evaluate((v) => {
    v.dataset.testMarker = 'initial';
    v.addEventListener('loadstart', () => (v.dataset.restarted = 'yes'));
    return { url: v.currentSrc, t: v.currentTime };
  });
  const to = path.join(s.media, 'Lecture 3.mp4');
  fs.copyFileSync(primary, to);

  const old = process.env.LOCALFLIX_RELEASE_DIR.endsWith('-preview');
  const status = () => api('getScanStatus');
  const t = Date.now();
  let completedAt;
  const scan = api('rescanFolder', folder.id).then((result) => {
    completedAt = Date.now();
    return result;
  });
  for (let i = 0; i < 80; i++) {
    const r = await status();
    if (r.status === 'GENERATING_THUMBNAILS' || r.status === 'PAUSED') break;
    await s.delay(100);
  }
  const elapsed = Date.now() - t;
  await s.delay(800);
  const waiting = await status();
  const count = (await linked()).videos.length;
  console.log(
    'Playback',
    elapsed,
    waiting.status,
    waiting.waitingForPlayback,
    count,
    waiting.thumbnailsQueued
  );
  if (!old) {
    assert(waiting.waitingForPlayback);
    assert.equal(count, 3);
    assert.equal(waiting.thumbnailsQueued, 1);
  }
  // Wait for a presented frame even on a throttled hidden Electron window.
  await p.waitForFunction((t) => document.querySelector('video')?.currentTime > t, snapshot.t, {
    timeout: 12000,
  });
  const state = await video.evaluate((v) => ({
    url: v.currentSrc,
    t: v.currentTime,
    marker: v.dataset.testMarker,
    restarted: v.dataset.restarted,
  }));
  assert.equal(state.url, snapshot.url);
  assert.equal(state.marker, 'initial');
  assert(!state.restarted);
  assert(state.t > snapshot.t);
  const resumed = Date.now();
  await p.keyboard.press('k');
  await s.delay(500);
  if (await video.evaluate((v) => !v.paused)) await p.keyboard.press('k');
  await p.waitForFunction(() => document.querySelector('video')?.paused, null, { timeout: 5000 });
  for (let i = 0; i < 60 && (await status()).status !== 'COMPLETED'; i++) await s.delay(150);
  const final = await status();
  console.log('Post-pause', final.status, final.waitingForPlayback, final.thumbnailsGenerated);
  assert.equal(final.status, 'COMPLETED');
  assert((await scan).success);
  console.log('Scan total ms', completedAt - t, 'after pause', completedAt - resumed);
  assert.equal((await linked()).videos.length, 3);
  await p.keyboard.press('Escape');
  await p.locator('[data-tour="player-overlay"]').waitFor({ state: 'detached' });
  await p.evaluate(() => (location.hash = '/library'));
  await p.getByText('Add Folder Target', { exact: true }).first().waitFor();
  const nested = await s.choose(s.nested);
  await api('toggleFolderWatcher', nested.id, false);
  const before = await api('getThumbnailMetrics');
  const start = Date.now();
  const result = await api('scanFolder', s.nested);
  const duration = Date.now() - start;
  const cached = await status();
  console.log(
    'Cached nested',
    duration,
    result,
    cached.cacheHits,
    (await api('getThumbnailMetrics')).regenerated - before.regenerated
  );
  assert.equal(result.count, 1);
  assert.equal((await api('getLibrary')).length, 3);
  if (!old) {
    assert.equal(cached.cacheHits, 1);
    assert.equal((await api('getThumbnailMetrics')).regenerated, before.regenerated);
    await controls(p, folder, primary);
  }
  assert.deepEqual(s.errors, []);
  console.log('Controls passed');
});

async function controls(p, folder, primary) {
  const { api, delay } = s;
  const help = p.locator('[data-tour="shortcuts-trigger"]'),
    widget = p.locator('[data-scan-widget]');
  const pause = widget.getByTitle('Pause Scan', { exact: true }),
    resume = widget.getByTitle('Resume Scan', { exact: true });
  const snap = (name) => p.screenshot({ path: path.join(s.root, name + '.png') });
  await widget.waitFor({ state: 'detached' });
  await p.mouse.move(24, 24);
  const bottom = async () => help.evaluate((b) => innerHeight - b.getBoundingClientRect().bottom);
  const home = await bottom();
  fs.copyFileSync(primary, path.join(s.media, 'Lecture 4.mp4'));
  await api('notifyPlaybackState', true);
  const result = api('rescanFolder', folder.id);
  const cdp = await p.context().newCDPSession(p);
  const geometry = async (expanded, scale) => {
    const g = await help.evaluate((b) => {
      const label = b.querySelector('span'),
        r = b.getBoundingClientRect(),
        i = b.querySelector('svg').getBoundingClientRect();
      const w = document.querySelector('[data-scan-widget]'),
        wr = w.getBoundingClientRect();
      const visible = (el) => {
        const a = el.getBoundingClientRect();
        return (
          a.right <= innerWidth &&
          a.bottom <= innerHeight &&
          a.left >= 0 &&
          a.top >= 0 &&
          el.contains(document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2))
        );
      };
      return {
        scale: devicePixelRatio,
        gap: wr.top - r.bottom,
        width: r.width,
        height: r.height,
        center: i.x + i.width / 2 - r.x - r.width / 2,
        label: label.offsetWidth,
        opacity: getComputedStyle(label).opacity,
        overflow: document.documentElement.scrollWidth - innerWidth,
        accessible: [b, ...w.querySelectorAll('button')].every(visible),
      };
    });
    console.log('layout', JSON.stringify(g));
    assert(Math.abs(g.scale - scale) < 0.001);
    assert(g.accessible);
    assert(g.gap >= 12 && g.gap <= 16);
    assert(g.overflow <= 0);
    if (expanded) {
      assert(g.width >= 150 && g.label > 90 && g.opacity === '1');
    } else {
      assert.equal(g.width, g.height);
      assert.equal(g.label, 0);
      assert.equal(g.opacity, '0');
      assert(Math.abs(g.center) < 1);
    }
  };
  try {
    await widget
      .getByText(/waiting for playback to pause/i)
      .first()
      .waitFor();
    await pause.click();
    await resume.waitFor();
    await snap('paused');
    await resume.click();
    await pause.waitFor();
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1536, 864],
      [1600, 900],
      [1920, 1080],
    ]) {
      for (const scale of [1, 1.25, 1.5]) {
        console.log('Viewport', width, height, scale);
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: scale,
          mobile: false,
        });
        await p.mouse.move(24, 24);
        await delay(460);
        const remove = p.getByRole('button', { name: 'Remove', exact: true }).last();
        await remove.evaluate((b) => {
          const panel = b.closest('.overflow-y-auto');
          panel.scrollTop = panel.scrollHeight;
        });
        await geometry(false, scale);
        if (scale === 1.25) await snap('collapsed-' + width);
        await help.hover();
        await delay(600);
        await geometry(true, scale);
        assert(
          await remove.evaluate((b) => {
            const r = b.getBoundingClientRect();
            return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          }),
          'Last folder action must scroll clear of expanded Help'
        );
        if (scale === 1.25) await snap('expanded-' + width);
      }
    }
    await p.mouse.move(24, 24);
    await p.keyboard.press('Tab');
    await help.focus();
    await delay(450);
    assert(await help.evaluate((b) => b.matches(':focus-visible') && b.offsetWidth > 150));
    await p.keyboard.press('Enter');
    const title = p.getByText('Help & Documentation', { exact: true });
    await title.waitFor();
    await title.locator('../../..').locator('button').first().click();
    await title.waitFor({ state: 'hidden' });
    await cdp.send('Emulation.clearDeviceMetricsOverride');
  } finally {
    await api('notifyPlaybackState', false);
  }
  assert((await result).success);
  await widget.getByText(/Scan Completed/).waitFor();
  await snap('completed');
  await widget.waitFor({ state: 'detached' });
  await delay(400);
  assert(Math.abs((await bottom()) - home) < 1);
  await snap('restored');
  // Exercise a terminal event and the next session without altering a real registration.
  fs.copyFileSync(primary, path.join(s.media, 'Lecture 5.mp4'));
  await api('notifyPlaybackState', true);
  try {
    const pending = api('rescanFolder', folder.id);
    await widget
      .getByText(/waiting for playback to pause/i)
      .first()
      .waitFor();
    await api('cancelScan');
    assert.equal((await pending).success, false);
    await widget
      .getByText(/cancelled/i)
      .first()
      .waitFor();
    assert.equal((await api('getScanStatus')).status, 'CANCELLED');
    await snap('cancelled');
  } finally {
    await api('notifyPlaybackState', false);
  }
  const empty = path.join(s.root, 'Empty');
  fs.mkdirSync(empty);
  const registered = await s.choose(empty);
  await api('toggleFolderWatcher', registered.id, false);
  const scanned = await api('scanFolder', empty);
  assert(scanned.success);
  assert.equal(scanned.count, 0);
  const current = await api('getScanStatus');
  assert.equal(current.folderId, registered.id);
  assert.equal(current.status, 'COMPLETED');
  console.log('Cancel and empty next session passed');
}
