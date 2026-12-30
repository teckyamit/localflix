'use strict';
const { prepare, exe } = require('./preview-smooth-sidebar.cjs');
const { _electron } = require('playwright-core');
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const pause = (t) => new Promise((resolve) => setTimeout(resolve, t));
// Run one scenario in a fresh user-data directory. Point LF_SIDEBAR_EVIDENCE at
// a private directory outside the project. The default binary is the local preview.
const mode = process.argv[2];
const scenarios = [
  'matrix',
  'study',
  'edge',
  'motion',
  'interact',
  'tv',
  'tv-idle',
  'quick',
  'course',
  'empty',
  'native',
  'film',
  'profile',
  'before',
  'after',
];
assert(scenarios.includes(mode), 'Choose a sidebar check: ' + scenarios.join(', '));
const out = process.env.LF_SIDEBAR_EVIDENCE;
assert(out && path.isAbsolute(out), 'Set LF_SIDEBAR_EVIDENCE to a private folder.');
assert(
  !path
    .resolve(out)
    .toLowerCase()
    .startsWith(path.resolve(__dirname, '..').toLowerCase() + path.sep),
  'Save screenshots outside the project.'
);
fs.mkdirSync(out, { recursive: true });
const executablePath =
  mode === 'before'
    ? path.resolve('release/Study-Approval-Preview/win-unpacked/LocalFlix.exe')
    : process.env.LF_SIDEBAR_QA_EXE || exe;
const { root, data } = prepare(mode === 'empty' ? 'empty' : 'library');
const save = (name, data) => fs.writeFileSync(path.join(out, name), data);
let app, p, win, cdp;
const errors = [];
const toggle = () => p.getByTestId('sidebar-toggle');
const side = () => p.locator('#app-sidebar-nav');
const click = () => toggle().evaluate((b) => b.click());
const shot = (name) => p.screenshot({ path: path.join(out, name + '.png'), timeout: 40000 });
async function start() {
  app = await _electron.launch({
    executablePath,
    cwd: root,
    args: [
      '--user-data-dir=' + data,
      ...(['edge', 'matrix', 'study'].includes(mode) ? ['--force-device-scale-factor=1'] : []),
    ],
    env: { ...process.env, PATH: process.env.SystemRoot + '\\System32' },
    timeout: 50000,
  });
  app.process().stderr.on('data', () => {});
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), data);
  for (let i = 0; i < 250 && !app.windows().some((w) => w.url().startsWith('file:')); i++) await pause(100);
  p = app.windows().find((w) => w.url().startsWith('file:'));
  assert(p);
  win = await app.browserWindow(p);
  await win.evaluate((w) => {
    w.webContents.setBackgroundThrottling(false);
    w.hide();
  });
  p.setDefaultTimeout(12500);
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.getByText('Study', { exact: true }).first().waitFor();
  cdp = await p.context().newCDPSession(p);
  await cdp.send('Performance.enable');
  console.log('Ready', root);
}
const choose = async (name) => {
  await p.getByText(name, { exact: true }).first().click();
  await toggle().waitFor();
  await pause(600);
};
async function viewport(width, height, scale = 1) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: scale,
    mobile: false,
  });
  await pause(355);
}
async function metrics() {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}
const geometry = () =>
  p.evaluate(() => {
    const a = document.querySelector('#app-sidebar-nav'),
      m = a.nextElementSibling;
    const rect = a.getBoundingClientRect();
    return {
      width: rect.width,
      left: m.getBoundingClientRect().left,
      collapsed: a.dataset.collapsed,
      viewport: innerWidth,
      scroll: document.documentElement.scrollWidth,
      route: location.hash,
      animations: document.getAnimations().filter((a) => a.id.startsWith('sidebar-')).length,
      stored: localStorage.getItem('localflix_sidebar_collapsed_v1'),
    };
  });
const cache = () =>
  fs
    .readdirSync(path.join(data, 'thumbnails'))
    .map((f) => [f, fs.statSync(path.join(data, 'thumbnails', f)).mtimeMs]);
async function bench() {
  await viewport(1366, 768);
  await choose('Entertainment');
  console.log(
    await p.evaluate(() => [
      document.querySelectorAll('main *').length,
      document.querySelectorAll('main .no-scrollbar > .flex-none.overflow-hidden').length,
      document.querySelectorAll('main .fixed').length,
    ])
  );
  await pause(4400);
  console.log(await geometry());
  await shot(mode + '-expanded');
  await pause(1000);
  const renderer = () =>
    app.evaluate(({ app }) =>
      app
        .getAppMetrics()
        .filter((m) => m.type === 'Tab')
        .map((m) => m.memory.workingSetSize)
    );
  await cdp.send('HeapProfiler.collectGarbage');
  const memoryBefore = await renderer(),
    before = cache(),
    a = await metrics();
  const run = await p.evaluate(async () => {
    const rail = document.querySelector('#app-sidebar-nav'),
      main = rail.nextElementSibling;
    const button = rail.querySelector('[data-testid="sidebar-toggle"]'),
      before = new Set(main.querySelectorAll('img'));
    const frames = [],
      events = [],
      durations = [],
      responses = [],
      tasks = [];
    const ob = new PerformanceObserver((l) => tasks.push(...l.getEntries().map((e) => e.duration)));
    ob.observe({ type: 'longtask' });
    let changes = 0,
      images = 0;
    const observer = new ResizeObserver(() => changes++);
    observer.observe(main);
    const mutations = new MutationObserver((records) => {
      for (const r of records)
        for (const n of r.addedNodes)
          if (n.nodeType === 1) images += Number(n.tagName === 'IMG') + n.querySelectorAll('img').length;
    });
    mutations.observe(main, { subtree: true, childList: true });
    const tick = () => new Promise((resolve) => requestAnimationFrame(() => resolve(performance.now())));
    await tick();
    await tick();
    changes = 0;
    for (let i = 0; i < 20; i++) {
      const initial = main.getBoundingClientRect().left;
      const t0 = await tick();
      button.click();
      let last = t0,
        first = 0,
        end = 0;

      const samples = [];
      while (performance.now() - t0 < 380 || (!end && performance.now() - t0 < 1800)) {
        const t = await tick(),
          left = main.getBoundingClientRect().left;
        samples.push([Math.round(t - t0), Math.round(left * 10) / 10]);
        if (last - t0 < 220) frames.push(t - last);
        last = t;
        if (!first && Math.abs(initial - left) > 0.1) first = t - t0;
        if (
          !end &&
          Math.abs(initial - left) > 0.1 &&
          Math.abs(left - rail.offsetWidth) < 0.1 &&
          ![...rail.getAnimations(), ...main.getAnimations()].some((a) => a.playState === 'running')
        )
          end = t - t0;
      }
      events.push(samples);
      responses.push(first);
      durations.push(end);
    }
    observer.disconnect();
    mutations.disconnect();
    ob.disconnect();
    return {
      frames,
      events,
      responses,
      durations,
      changes,
      tasks,
      images,
      thumbs: before.size,
      removed: [...before].filter((x) => !x.isConnected).length,
    };
  });
  const b = await metrics();
  await pause(650);
  await cdp.send('HeapProfiler.collectGarbage');
  const idle = await metrics(),
    memoryAfter = await renderer();
  const mean = (arr) => +(arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(2);
  const f = run.frames.slice().sort((a, b) => a - b),
    delta = (k) => +(b[k] - a[k]).toFixed(4);
  const summary = {
    memoryBefore,
    memoryAfter,
    heapIdle: +(idle.JSHeapUsedSize / 1048576).toFixed(2),
    response: mean(run.responses.filter(Boolean)),
    end: mean(run.durations.filter(Boolean)),
    unsettled: run.durations.filter((t) => !t).length,
    avg: mean(f),
    p95: +f[Math.ceil(0.95 * f.length) - 1].toFixed(2),
    max: +f.at(-1).toFixed(2),
    drops: f.reduce((s, v) => s + Math.max(0, Math.round(v / 16.667) - 1), 0),
    longTasks: run.tasks.length,
    layouts: delta('LayoutCount'),
    styles: delta('RecalcStyleCount'),
    mainResizes: run.changes,
    threadMs: delta('ThreadTime') * 1000,
    taskMs: delta('TaskDuration') * 1000,
    heapBefore: +(a.JSHeapUsedSize / 1048576).toFixed(2),
    heapAfter: +(b.JSHeapUsedSize / 1048576).toFixed(2),
    addedImages: run.images,
    images: run.thumbs,
    removed: run.removed,
    cacheUnchanged: JSON.stringify(before) === JSON.stringify(cache()),
  };
  save(mode + '.json', JSON.stringify({ summary, run, a, b }, null, 2));
  console.log(summary, run.events[4]);
}
async function main() {
  await start();
  if (mode === 'empty') {
    await p.getByText('Skip Setup', { exact: true }).click();
    await choose('Study');
    await twice();
    return;
  }
  if (mode === 'before' || mode === 'after') await bench();
  else if (mode === 'profile') await profile();
  else await check();
  assert.deepEqual(errors, []);
}
main()
  .catch(async (e) => {
    console.error(e, errors);
    process.exitCode = 1;
    if (p && !p.isClosed()) await shot(mode + '-failed').catch(() => {});
  })
  .finally(async () => {
    if (app) await app.close();
  });

async function profile() {
  await viewport(1366, 768);
  await choose('Entertainment');
  await pause(2800);
  const events = [];
  cdp.on('Tracing.dataCollected', (e) => events.push(...e.value));
  await cdp.send('Tracing.start', {
    categories: 'devtools.timeline,v8.execute,blink.user_timing,disabled-by-default-devtools.timeline',
  });
  const times = await p.evaluate(async () => {
    const main = document.querySelector('main'),
      btn = document.querySelector('[data-testid=sidebar-toggle]');
    const times = [];
    for (let i = 0; i < 6; i++) {
      performance.mark('toggle-' + i);
      const a = performance.now();
      btn.click();
      const b = performance.now();
      await Promise.resolve();
      const c = performance.now();
      const t = getComputedStyle(main).translate;
      const d = performance.now();
      const r = main.getBoundingClientRect();
      const e = performance.now();
      times.push([b - a, c - b, d - c, e - d, t, r.x]);
      await new Promise((r) => setTimeout(r, 620));
    }
    return times;
  });
  const done = new Promise((res) => cdp.once('Tracing.tracingComplete', res));
  await cdp.send('Tracing.end');
  await done;
  const rows = events
    .filter((e) => e.dur && e.dur > 1000)
    .map((e) => [
      e.name,
      Math.round(e.dur / 100) / 10,
      e.args?.elementCount ?? e.args?.endData?.elementCount ?? '',
    ]);
  console.log(times, rows.sort((a, b) => b[1] - a[1]).slice(0, 12));
  save(
    'trace.json',
    JSON.stringify({ times, events: events.filter((e) => e.dur > 400 || e.name.startsWith('toggle-')) })
  );
}

const id = (k) => p.getByTestId(k);
const nav = (key) => side().locator('a[href="#/' + key + '"]');
const direct = (locator) => locator.evaluate((el) => el.click());
async function settle(width) {
  await p.waitForFunction(
    (w) => {
      const a = document.querySelector('#app-sidebar-nav');
      return (
        a &&
        !a.hasAttribute('data-sliding') &&
        a.offsetWidth === w &&
        a.nextElementSibling.getBoundingClientRect().left === w
      );
    },
    width,
    { timeout: 5500 }
  );
  const g = await geometry();
  assert.equal(g.scroll, g.viewport);
  assert.equal(g.animations, 0);
}
async function twice() {
  const g = await geometry();
  await click();
  await settle(g.width === 72 ? 220 : 72);
  await click();
  await settle(g.width);
}
async function swap(name) {
  if (!(await p.getByRole('menu').count())) await direct(id('sidebar-profile-trigger'));
  await direct(p.getByRole('menuitem', { name: new RegExp(name) }));
  await p.waitForFunction(
    (n) =>
      document.querySelector('[data-testid=sidebar-profile-trigger]')?.textContent.includes(n) ||
      document.querySelector('[data-testid=sidebar-profile-trigger]')?.ariaLabel?.includes(n),
    name
  );
  await pause(600);
}
async function matrix(name) {
  const results = [];
  for (const [w, h] of [
    [1280, 720],
    [1366, 768],
    [1536, 864],
    [1920, 1080],
    [2560, 1440],
    [900, 680],
    [959, 720],
    [960, 720],
    [961, 720],
  ]) {
    for (const scale of [1, 1.25, 1.5]) {
      await viewport(w, h, scale);
      await settle(w <= 960 ? 72 : 220);
      const a = await geometry();
      if (w === 961 && a.viewport === 962) console.log('CDP rounded', w, scale, 'to', a.viewport);
      else assert.equal(a.viewport, w);
      assert.notEqual(a.stored, 'true');
      const check = await p.evaluate(() => {
        const root = document.querySelector('#app-sidebar-nav'),
          box = (e) => e.getBoundingClientRect();
        const centers = [...root.querySelectorAll('nav a svg,[data-testid=sidebar-toggle] svg')].map(
          (e) => box(e).x + box(e).width / 2
        );
        const crop = [
          ...root.querySelectorAll(
            '[data-sidebar-label] span, nav [data-sidebar-label], [data-sidebar-label]'
          ),
        ]
          .filter((e) => e.offsetWidth && e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.textContent);
        return { centers, crop, dpr: devicePixelRatio, height: innerHeight };
      });
      assert(Math.abs(check.dpr - scale) < 0.001);
      assert.equal(check.height, h);
      assert(
        check.centers.every((x) => Math.abs(x - 36) < 0.6),
        JSON.stringify(check)
      );
      results.push({ w, h, scale, ...a, ...check });
      if (scale === 1 || (w === 961 && a.viewport === 961)) await shot(name + '-' + w);
      if (w > 960) {
        await click();
        await settle(72);
        if (w === 1366 && scale === 1) await shot(name + '-collapsed');
        await click();
        await settle(220);
      }
      save(name + '.json', JSON.stringify(results, null, 2));
    }
    console.log(name, w, results.at(-1).crop);
  }
  await viewport(1366, 768);
}
async function check() {
  await viewport(1366, 768);
  if (mode === 'study' || mode === 'matrix') {
    const name = mode === 'study' ? 'Study' : 'Entertainment';
    await choose(name);
    await matrix(name);
    return;
  }
  await choose(mode.startsWith('course') ? 'Study' : 'Entertainment');
  if (mode === 'edge') {
    for (const name of ['Entertainment', 'Study']) {
      if (name === 'Study') await swap('Study');
      for (const scale of [1.25, 1, 1.5]) {
        await viewport(961, 720, scale);
        await settle(220);
        const g = await geometry();
        console.log(name, scale, g.viewport, g.width, g.left);
        if (g.viewport === 961) {
          console.log('Effective scale', await p.evaluate(() => devicePixelRatio));
          await shot(name + '-961');
          await twice();
        }
      }
    }
  }
  if (mode === 'interact') await interact();
  if (mode === 'tv' || mode === 'tv-idle') await tv();
  if (mode === 'quick') await quick();
  if (mode === 'course') await course();
  if (mode === 'film') await film();
  if (mode === 'motion') await motion();
  if (mode === 'native') await native();
  console.log('PASS', mode, await geometry(), errors);
}

async function motion() {
  await settle(220);
  const mid = await p.evaluate(async () => {
    const rail = document.querySelector('#app-sidebar-nav'),
      btn = rail.querySelector('button[data-testid=sidebar-toggle]');
    const tracks = () => document.getAnimations().filter((a) => a.id.startsWith('sidebar-'));
    btn.click();
    await Promise.resolve();
    const group = tracks();
    group.forEach((a) => {
      a.pause();
      a.currentTime = 47;
    });
    const x = () => rail.nextElementSibling.getBoundingClientRect().left;
    const initial = x(),
      edge = rail.querySelector('[data-sidebar-edge]').getBoundingClientRect().right;
    const steps = group.map((a) => [a.id, a.effect.getTiming().duration]);
    return { initial, edge, steps };
  });
  console.log('Mid', mid);
  assert(mid.initial > 72 && mid.initial < 220);
  assert(Math.abs(mid.initial - mid.edge) < 1);
  assert(mid.steps.length >= 3 && new Set(mid.steps.map((t) => t[0])).size === mid.steps.length);
  assert(mid.steps.every((a) => a[1] === 155));
  await shot('mid');
  const reverse = await p.evaluate(async () => {
    const rail = document.querySelector('#app-sidebar-nav'),
      btn = rail.querySelector('button[data-testid=sidebar-toggle]');
    const tracks = () => document.getAnimations().filter((a) => a.id.startsWith('sidebar-'));
    const original = tracks(),
      x = () => rail.nextElementSibling.getBoundingClientRect().left;
    const before = x();
    btn.click();
    await Promise.resolve();
    return [before, x(), tracks().length, tracks().every((a) => original.includes(a))];
  });
  console.log('Reversal', reverse);
  assert.equal(reverse[0], reverse[1]);
  assert.deepEqual(reverse.slice(2), [mid.steps.length, true]);
  await settle(220);
  const rapid = await p.evaluate(async () => {
    const btn = document.querySelector('[data-testid=sidebar-toggle]'),
      groups = [];
    for (let i = 0; i < 30; i++) {
      btn.click();
      await Promise.resolve();
      groups.push([
        document.getAnimations().filter((a) => a.id.startsWith('sidebar-')).length,
        btn.getAttribute('aria-expanded'),
      ]);
      await new Promise((r) => setTimeout(r, 12));
    }
    return groups;
  });
  assert(rapid.every(([count, e], i) => count <= mid.steps.length && e === String(i % 2 === 1)));
  await settle(220);
  console.log('30 rapid toggles', await geometry());
  await toggle().press('Enter');
  await settle(72);
  await toggle().press('Space');
  await settle(220);
  await click();
  await viewport(959, 720);
  await settle(72);
  assert.equal((await geometry()).stored, 'true');
  await viewport(1280, 720);
  await settle(72);
  await click();
  await settle(220);
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });
  const instant = async () =>
    p.evaluate(async () => {
      const btn = document.querySelector('[data-testid=sidebar-toggle]');
      const widths = [];
      for (let i = 0; i < 2; i++) {
        btn.click();
        await Promise.resolve();
        widths.push([
          document.querySelector('main').getBoundingClientRect().left,
          document.getAnimations().filter((a) => a.id.startsWith('sidebar-')).length,
        ]);
      }
      return widths;
    });
  assert.deepEqual(await instant(), [
    [72, 0],
    [220, 0],
  ]);
  await cdp.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }],
  });
  console.log('Resize, reduced motion and keyboard passed');
  await nav('settings').click();
  await p.getByText('Appearance', { exact: true }).first().click();
  const control = p.getByText('Animations', { exact: true }).locator('../..').locator('button');
  await control.click();
  await pause(250);
  assert.deepEqual(await instant(), [
    [72, 0],
    [220, 0],
  ]);
  await control.click();
  console.log('App motion preference passed');
  await shot('settings');
  await click();
  await settle(72);
  await app.close();
  await start();
  await choose('Entertainment');
  await settle(72);
  assert.equal((await geometry()).stored, 'true');
  await click();
  await settle(220);
  await app.close();
  await start();
  await choose('Study');
  await settle(220);
  assert.equal((await geometry()).stored, 'false');
  console.log('Both preferences restored');
}
async function tv() {
  await nav('tv').click();
  const cards = id('tv-series-card');
  await cards.first().waitFor();
  console.log('TV cards', await cards.count());
  await shot('TV');
  await cards
    .filter({ hasText: /Money Heist/i })
    .first()
    .click();
  const season = p.getByLabel('Select season'),
    codes = () => id('tv-episode-row').evaluateAll((elements) => elements.map((e) => e.dataset.episodeCode));
  await season.click();
  await p.getByRole('option').nth(1).click();
  await pause(450);
  const rows = await codes();
  assert(rows.length && rows.every((x, i) => x.startsWith('S02E') && (!i || x > rows[i - 1])));
  await twice();
  assert.deepEqual(await codes(), rows);
  await shot('TV-season');
  console.log('Season preserved', rows.length);
  const last = id('tv-episode-row').last();
  await last.locator('[title]').first().click();
  const playing = () =>
    p.waitForFunction(() => {
      const v = document.querySelector('video');
      return v && !v.paused && v.currentTime > 0 && v.videoWidth > 0;
    });
  await playing();
  const v = p.locator('video').first();
  const src = await v.evaluate((el) => el.currentSrc);
  await direct(p.getByTitle('Up Next Queue'));
  await pause(300);
  await shot('TV-queue');
  await direct(p.getByTitle('Up Next Queue'));
  await direct(p.getByTitle(/Minimize to Mini Player/));
  await pause(500);
  await side().getByLabel('Restore Full Media Player').waitFor();
  const t = await v.evaluate((el) => {
    window.previewVideo = el;
    window.previewLog = [];
    for (const name of ['play', 'pause', 'seeking', 'emptied', 'timeupdate', 'ended', 'loadstart']) {
      el.addEventListener(name, () => window.previewLog.push([name, Math.round(performance.now()), el.currentTime]));
    }
    return el.currentTime;
  });
  if (mode === 'tv-idle') await pause(4900);
  else {
    await toggle().click();
    await settle(72);
    await shot('TV-mini');
    await toggle().click();
    await settle(220);
    await pause(850);
  }
  const after = await v.evaluate((el) => [el.currentSrc, el.currentTime, el.paused]);
  const events = await v.evaluate(el => ({ sameElement: window.previewVideo === el, log: window.previewLog }));
  save(mode + '-events.json', JSON.stringify(events, null, 2));
  console.log('Playback', t, after[1], 'same source', after[0] === src, 'same element', events.sameElement, 'interruptions', events.log.filter(e=>e[0]!=='timeupdate'));
  assert(events.sameElement);
  assert(after[0] === src && after[1] > t && !after[2]);
  await direct(side().getByLabel('Restore Full Media Player'));
  await pause(300);
  await direct(p.getByTitle('Next Video (Shift + →)'));
  await p.waitForFunction((old) => {
    const v = document.querySelector('video');
    return v && v.currentSrc && v.currentSrc !== old && !v.paused;
  }, src);
  await playing();
  await shot('TV-next');
  console.log('Next episode played');
}

async function interact() {
  await toggle().click();
  await settle(72);
  await nav('tv').hover();
  await id('sidebar-tooltip').waitFor();
  const rect = await id('sidebar-tooltip').boundingBox();
  assert(rect.x >= 72 && rect.y >= 0 && rect.y + rect.height <= 768);
  await shot('tooltip');
  await click();
  await settle(220);
  const result = await p.evaluate(async () => {
    const parent = document.querySelector('main > div'),
      button = document.querySelector('[data-testid=sidebar-toggle]');
    parent.scrollTop = 300;
    await new Promise((r) => requestAnimationFrame(r));
    button.click();
    parent.scrollTop += 140;
    const y = parent.scrollTop;
    await new Promise((r) => setTimeout(r, 850));
    return [y, parent.scrollTop];
  });
  console.log('Scroll', result);
  assert(result[0] > 0 && Math.abs(result[0] - result[1]) < 2);
  await settle(72);
  await p.evaluate(async () => {
    document.querySelector('[data-testid=sidebar-toggle]').click();
    await Promise.resolve();
    document.querySelector('a[href="#/movies"]').click();
  });
  await settle(220);
  await p.waitForFunction(() => location.hash === '#/movies');
  const loading = await p.evaluate(async () => {
    const end = performance.now() + 3500;
    while (performance.now() < end) {
      const count = [...document.querySelectorAll('main img')].filter((i) => !i.complete).length;
      if (count) {
        document.querySelector('[data-testid=sidebar-toggle]').click();
        return count;
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
    return 0;
  });
  console.log('Pending thumbnail requests at toggle', loading);
  if (loading) await settle(72);
  else {
    await click();
    await settle(72);
  }
  await shot('Movies');
  await nav('music').click();
  await twice();
  await nav('search').click();
  await p.getByText('More Filters', { exact: true }).first().waitFor();
  const input = p.locator('main input[type=text],main input[type=search]').first();
  await input.fill('watch');
  assert.equal(await input.inputValue(), 'watch');
  await pause(650);
  assert.equal(await input.inputValue(), 'watch');
  await twice();
  assert.equal(await input.inputValue(), 'watch');
  await shot('Search');
  for (const page of ['library', 'tags', 'statistics', 'home']) {
    await nav(page).click();
    await p.waitForFunction((name) => location.hash === '#/' + name, page);
    console.log('Navigation', page);
    await pause(250);
    await twice();
  }
  await click();
  await settle(220);
  await p.evaluate(async () => {
    document.querySelector('[data-testid=sidebar-toggle]').click();
    await Promise.resolve();
    document.querySelector('[data-testid=sidebar-profile-trigger]').click();
    await Promise.resolve();
    [...document.querySelectorAll('[role=menuitem]')].find((e) => e.innerText.includes('Study')).click();
  });
  await nav('learning-hub').waitFor();
  await settle(72);
  await nav('learning-hub').click();
  await twice();
  await shot('Learning-Hub');
  await swap('Entertainment');
  await nav('tv').waitFor();
  await settle(72);
}
async function quick() {
  const panel = id('quick-playlists-panel'),
    row = id('quick-playlist-row'),
    open = async () => {
      await direct(id('quick-playlists-trigger'));
      await panel.waitFor();
      await pause(300);
    };
  const layout = async () => {
    const pos = await panel.boundingBox();
    const g = await geometry();
    console.log('Panel', pos);
    assert(
      pos.x >= 72 &&
        pos.x + pos.width <= g.viewport &&
        pos.y >= 0 &&
        pos.y + pos.height <= (await p.evaluate(() => innerHeight)) + 1
    );
  };
  await p.evaluate(async () => {
    for (const name of ['Test 1', 'Test 2', 'हिन्दी पाठ वीडियो ' + 'Long name '.repeat(6)])
      await window.api.createPlaylist({ name });
  });
  await swap('Study');
  await swap('Entertainment');
  await settle(220);
  await p.evaluate(async () => {
    document.querySelector('[data-testid=sidebar-toggle]').click();
    await Promise.resolve();
    document.querySelector('[data-testid=quick-playlists-trigger]').click();
  });
  await settle(72);
  await panel.waitFor();
  await layout();
  await shot('Quick');
  console.log('Rows', await row.count());
  assert((await row.count()) >= 6);
  await id('quick-playlists-search').fill('हिन्दी');
  await pause(200);
  assert.equal(await row.count(), 1);
  await shot('Unicode');
  await p.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden', timeout: 2600 });
  await open();
  await p.mouse.click(700, 320);
  await panel.waitFor({ state: 'hidden' });
  await open();
  await click();
  await settle(220);
  assert(!(await panel.count()));
  await click();
  await settle(72);
  await open();
  await id('quick-playlists-create').click();
  const input = side().locator('input[type=text]').last();
  await input.fill('Sidebar QA');
  await twice();
  assert.equal(await input.inputValue(), 'Sidebar QA');
  await side().getByRole('button', { name: 'Create Playlist', exact: true }).last().click();
  await pause(500);
  await open();
  const ours = row.filter({ hasText: 'Sidebar QA' });
  await ours.getByTestId('quick-playlist-more').click();
  await p.locator('[data-context-menu]').getByText('Rename...').click();
  await input.fill('Renamed QA');
  await side().getByText('Save Changes').click();
  await pause(500);
  if (!(await panel.count())) await open();
  const renamed = row.filter({ hasText: 'Renamed QA' });
  await renamed.getByTestId('quick-playlist-more').click();
  let confirmation = '';
  p.once('dialog', async (d) => {
    confirmation = d.message();
    await d.dismiss();
  });
  await p.locator('[data-context-menu]').getByText('Delete Playlist').click();
  assert(confirmation.includes('Renamed QA'));
  if (!(await panel.count())) await open();
  await renamed.locator('button').first().click();
  await pause(600);
  await open();
  assert.equal(await renamed.getAttribute('data-active'), 'true');
  assert.match(await id('quick-playlists-view-all').innerText(), /View All Playlists/i);
  await id('quick-playlists-view-all').click();
  await p.waitForFunction(() => location.hash === '#/playlists');
  console.log('Create, rename, cancel deletion, active playlist and view all passed');
  await direct(id('sidebar-profile-trigger'));
  await shot('profile');
  await swap('Study');
  await viewport(900, 680, 1.5);
  await open();
  await layout();
  await shot('Quick-Study');
  assert.match(await id('quick-playlists-view-all').innerText(), /View All Learning Paths/i);
  await id('quick-playlists-view-all').click();
  await p.waitForFunction(() => location.hash === '#/playlists');
}
async function course() {
  const list = side()
    .locator('[draggable=true]')
    .filter({ hasText: /python/i })
    .first();
  await list.click();
  await pause(750);
  const rows = p.locator('[data-course-row]'),
    sequence = () => rows.evaluateAll((all) => all.map((e) => e.dataset.courseRow));
  await rows.first().waitFor();
  const start = await sequence();
  assert(start.length);
  await twice();
  assert.deepEqual(await sequence(), start);
  await shot('Study-playlist');
  console.log('Playlist preserved', start.length);
  const filter = p.locator('main input[type=text]').first();
  if (await filter.isVisible()) {
    await filter.fill('a');
    await pause(360);
    const before = await sequence();
    await twice();
    assert.equal(await filter.inputValue(), 'a');
    assert.deepEqual(await sequence(), before);
    await filter.fill('');
    await pause(450);
  }
  const data = await p.evaluate(() => window.api.getPlaylists());
  const chosen = data.find((list) => list.videos.some((v) => v.videoId === start[0]));
  assert(chosen);
  const fixture = chosen.videos
    .slice(0, 14)
    .map(({ video }, i) => ({
      position: i + 1,
      title: (video.title || path.parse(video.filePath).name) + ' workshop',
    }));
  await p.getByText('More', { exact: true }).first().click();
  await p.locator('[data-context-menu]').getByText('Import Course Sequence', { exact: true }).click();
  const d = p.locator('dialog[open]').first();
  await d
    .locator('input[type=file]')
    .setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fixture)),
    });
  await d.locator('tbody tr').first().waitFor();
  const box = d.locator('tbody input:enabled').first();
  console.log(
    'Review options',
    await d.locator('tbody input:enabled').count(),
    await d.locator('tbody tr').first().locator('button').allTextContents()
  );
  await box.click();
  await pause(320);
  await viewport(950, 720);
  await settle(72);
  assert(await box.isChecked());
  await viewport(1366, 768);
  await settle(220);
  assert(await box.isChecked());
  await shot('Study-import');
  console.log('Approval retained');
  const target = d.locator('tbody tr').last();
  await target.locator('button.text-left.text-emerald-400').first().click({ timeout: 3000 });
  const select = d.locator('select[aria-label^="Match row"]');
  const choice = await select.evaluate(
    (el) =>
      Array.from(el.options).find(
        (o) => o.value && !o.value.startsWith(':') && !o.disabled && o.value !== el.value
      )?.value
  );
  assert(choice);
  p.once('dialog', async (dialog) => dialog.accept());
  await select.selectOption(choice);
  await pause(450);
  const review = await target.innerText();
  assert.match(review, /manual/i);
  await viewport(900, 680);
  await settle(72);
  await viewport(1366, 768);
  await settle(220);
  assert.equal(await target.innerText(), review);
  await shot('Study-manual');
  console.log('Manual choice retained');
}

async function film() {
  const media = path.join(out, 'transition-' + Date.now());
  fs.mkdirSync(media);
  const frames = [];
  await viewport(1280, 720);
  await pause(1350);
  const record = (e) => {
    cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {});
    frames.push({ timestamp: e.metadata.timestamp, data: e.data });
  };
  cdp.on('Page.screencastFrame', record);
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 83,
    maxWidth: 1280,
    maxHeight: 720,
    everyNthFrame: 1,
  });
  await pause(450);
  for (let i = 0; i < 8; i++) {
    await click();
    await settle(i % 2 ? 220 : 72);
    await pause(300);
  }
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', record);
  console.log('Captured', frames.length);
  assert(frames.length > 8);
  const concat =
    frames
      .map(({ data, timestamp }, i) => {
        fs.writeFileSync(path.join(media, i + '.jpg'), Buffer.from(data, 'base64'));
        return (
          'file ' +
          i +
          '.jpg\nduration ' +
          (i === frames.length - 1 ? 0.35 : Math.max(0.001, frames[i + 1].timestamp - timestamp))
        );
      })
      .join('\n') +
    '\nfile ' +
    (frames.length - 1) +
    '.jpg\n';
  fs.writeFileSync(path.join(media, 'frames.txt'), concat);
  require('node:child_process').execFileSync(
    path.resolve('node_modules/ffmpeg-static/ffmpeg.exe'),
    [
      '-v',
      'error',
      '-f',
      'concat',
      '-i',
      'frames.txt',
      '-vf',
      'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-threads',
      '2',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-an',
      'sidebar.mp4',
    ],
    { cwd: media, windowsHide: true }
  );
  console.log(media);
}
async function native() {
  await cdp.send('Emulation.clearDeviceMetricsOverride');
  await win.evaluate((w) => {
    w.showInactive();
    w.maximize();
  });
  await pause(850);
  const metrics = () => win.evaluate((w) => [w.getBounds(), w.isMaximized()]);
  console.log('Maximized', await metrics(), await p.evaluate(() => devicePixelRatio));
  await twice();
  await shot('native-max');
  await win.evaluate((w) => w.unmaximize());
  await pause(850);
  console.log('Restored', await metrics());
  await twice();
  await shot('native-normal');
  await win.evaluate((w) => w.hide());
  await nav('settings').click();
  await p.getByText('Appearance', { exact: true }).first().click();
  await p
    .getByText(/^light$/i)
    .first()
    .click({ timeout: 4000 });
  await twice();
  await shot('Light');
}
