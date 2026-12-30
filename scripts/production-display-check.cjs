'use strict';
// Standalone QA. Metrics are emitted to the local test log, never the application.
const assert = require('node:assert/strict');
const s = require('./qa-session.cjs');
const { api, delay } = s;
s.run(async () => {
  await s.launch();
  const app = s.electronApp,
    p = s.page;
  const cdp = await p.context().newCDPSession(p);
  const profiles = await api('getProfiles');
  p.setDefaultTimeout(30000);
  const welcome = p.getByText('Skip Setup', { exact: true });
  await welcome.waitFor({ timeout: 20000 });
  await welcome.click();
  const baseline = await s.mem();
  console.log('Baseline', JSON.stringify(baseline));
  for (const profile of profiles.filter((r) => ['study', 'entertainment'].includes(r.kind))) {
    const time = Date.now();
    if (profile.kind === 'study') await p.getByText('Study', { exact: true }).first().click();
    else {
      await p.getByTestId('sidebar-profile-trigger').click();
      await p.getByRole('menuitem', { name: /Entertainment/ }).click();
    }
    await p.getByTestId('sidebar-toggle').waitFor();
    await p.waitForFunction(
      async (id) => (await window.api.getActiveProfile())?.id === id,
      profile.id
    );
    console.log('Switch', profile.kind, Date.now() - time);
    for (const get of ['getLibrary', 'getPlaylists', 'getFolders'])
      assert.equal((await api(get)).length, 0);
    const start = Date.now();
    await api('universalSearch', 'empty');
    console.log('Empty search', Date.now() - start);
    const rows = [];
    for (const [width, height] of [
      [1280, 720],
      [1366, 768],
      [1536, 864],
      [1600, 900],
      [1920, 1080],
      [2560, 1440],
      [3840, 2160],
    ]) {
      for (const deviceScaleFactor of [1, 1.25, 1.5, 1.75, 2]) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor,
          mobile: false,
          dontSetVisibleSize: true,
        });
        await delay(90);
        const box = await p.evaluate(() => {
          const nav = document.querySelector('#app-sidebar-nav'),
            main = nav.nextElementSibling;
          const t = document
            .querySelector('[data-testid="sidebar-toggle"]')
            .getBoundingClientRect();
          return [
            window.innerWidth,
            document.documentElement.scrollWidth - window.innerWidth,
            main.getBoundingClientRect().left,
            t.width,
            t.height,
          ];
        });
        rows.push([width, deviceScaleFactor, ...box]);
      }
    }
    console.log(
      'Matrix',
      profile.kind,
      rows.length,
      JSON.stringify(
        rows.filter(
          ([w, , iw, overflow, start, tw, th]) =>
            w !== iw || overflow > 1 || ![72, 220].includes(start) || !tw || !th
        )
      )
    );
    assert.equal(rows.length, 35);
    assert(
      rows.every(
        ([w, , iw, overflow, start, tw, th]) =>
          w === iw && overflow <= 1 && [72, 220].includes(start) && tw > 0 && th > 0
      )
    );
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    const timing = await p.evaluate(async () => {
      const rail = document.querySelector('#app-sidebar-nav'),
        main = rail.nextElementSibling;
      const btn = document.querySelector('[data-testid=sidebar-toggle]');
      const left = () => main.getBoundingClientRect().left;
      const tick = () => new Promise((r) => requestAnimationFrame(r));
      const delay = (t) => new Promise((r) => setTimeout(r, t));
      const initial = left(),
        widths = [],
        gaps = [],
        durations = [];
      for (let i = 0; i < 8; i++) {
        btn.click();
        let last = await tick(),
          begin = last;
        while (rail.hasAttribute('data-sliding') && last - begin < 2000) {
          let t = await tick();
          gaps.push(t - last);
          last = t;
        }
        durations.push(last - begin);
        widths.push(left());
        await delay(60);
      }
      btn.click();
      await delay(50);
      btn.click();
      await delay(550);
      const sorted = gaps.sort((a, b) => a - b),
        pct = (n) => sorted[Math.floor(sorted.length * n)];
      return {
        initial,
        widths,
        gaps: gaps.length,
        durations,
        avg: gaps.reduce((a, b) => a + b, 0) / gaps.length,
        p95: pct(0.95),
        p99: pct(0.99),
        reversed: left(),
      };
    });
    console.log('Sidebar', profile.kind, JSON.stringify(timing));
    assert.equal(timing.initial, timing.reversed);
    assert(timing.widths.every((w, i) => w === (i % 2 ? timing.initial : 292 - timing.initial)));
  }
  assert.equal(profiles.filter((r) => ['study', 'entertainment'].includes(r.kind)).length, 2);
  assert.deepEqual(s.errors, []);
  console.log('Display and empty profile checks passed');
});
