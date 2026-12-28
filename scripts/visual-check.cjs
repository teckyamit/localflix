const s = require('./qa-session.cjs'),
  seed = require('./visual-fixtures.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  p = require('node:path');
const dir = p.resolve('docs/ui-validation');
fs.mkdirSync(dir, { recursive: true });
s.run(async () => {
  await seed(s);
  await s.launch();
  const page = s.page;
  page.setDefaultTimeout(13000);
  const click = async (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => el.click());
  const ready = async (selector) => page.locator(selector).first().waitFor();
  const route = async (name) => {
    await page.evaluate((n) => {
      location.hash = '/' + n;
    }, name);
    await s.delay(420);
  };
  const profile = async (name) => {
    await route('');
    await page
      .getByText(name, { exact: true })
      .first()
      .evaluate((el) => el.click());
    await ready('.lf-content');
    await s.delay(800);
  };
  const size = async (w, h) => {
    await page.setViewportSize({ width: w, height: h });
    await s.delay(200);
  };
  const shots = [],
    bounds = [];
  async function capture(name, selectors = []) {
    await s.delay(260);
    let metrics = await page.evaluate(
      (sel) =>
        sel.map((s) => {
          const node = document.querySelector(s);
          if (!node) return [s];
          const { x, y, width, height } = node.getBoundingClientRect();
          return [s, ...[x, y, width, height].map(Math.round)];
        }),
      selectors
    );
    console.log(name, JSON.stringify(metrics));
    await page.screenshot({ path: p.join(dir, name + '.png') });
    shots.push({ name, metrics });
  }
  async function matrix(name) {
    for (const [w, h] of [
      [1024, 640],
      [1280, 720],
      [1366, 768],
      [1536, 864],
      [1920, 1080],
      [2560, 1440],
      [1672, 941],
    ]) {
      await size(w, h);
      const checks = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll(
            '.lf-header,.lf-content,.lf-actionsbar,.lf-player-controls,.lf-queue,.lf-lecture-body'
          )
        )
          .filter((n) => n.scrollWidth > n.clientWidth + 2)
          .map((n) => n.className)
      );
      bounds.push({ name, w, h, overflow: checks });
      if ([1366, 1920].includes(w))
        await page.screenshot({ path: p.join(dir, name + '-' + w + '.png') });
    }
  }
  await size(1672, 941);
  await capture('13-Profile-selection');
  await profile('Study');
  await ready('.lf-resume');
  await capture('01-Study-Home-Implemented', [
    '.lf-header',
    '.lf-rail',
    '.lf-resume',
    '.lf-course .lf-art',
    '.lf-recent',
  ]);
  await matrix('Study');
  await click('.lf-resume .primary');
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 50);
  await page.keyboard.press('k');
  await ready('.lf-queue');
  await click('.lf-actionsbar .primary');
  await page.locator('.lf-tools textarea').fill('Compare warm and cool tones in the spectrum.');
  await click('.lf-tools form .primary');
  await ready('.lf-time');
  assert((await s.api('getPlayerNotes'))[0].timestamp > 50);
  await capture('02-Lecture-Player-Implemented', [
    '.lf-video',
    '.lf-queue',
    '.lf-lesson',
    '.lf-tabs',
  ]);
  await matrix('Lecture');
  await click('.lf-player-controls [title="Playback speed"]');
  await click('.lf-rates button:nth-child(5)');
  await click('.lf-queue button[role=switch]');
  assert.equal(await page.locator('video').evaluate((v) => v.playbackRate), 1.5);
  await click('.lf-overlay>button');
  await page.locator('video').waitFor({ state: 'detached' });
  await route('courses');
  await capture('04-Courses');
  await click('.lf-course');
  await ready('.lf-recent');
  await capture('05-Course-details');
  await route('notes');
  await ready('.lf-time');
  await capture('06-Notes');
  await route('analytics');
  await capture('07-Analytics');
  await route('settings');
  await capture('12-Settings');
  await profile('Entertainment');
  await ready('.lf-hero button');
  assert.equal((await s.api('getPlayerNotes')).length, 0);
  await capture('03-Entertainment-Home-Implemented', [
    '.lf-header',
    '.lf-hero',
    '.lf-row h2',
    '.wide .lf-art',
    '.lf-row:not(.wide) .lf-art',
  ]);
  await matrix('Cinema');
  await route('movies');
  await capture('08-Movies');
  await route('tv');
  await capture('09-Series');
  await click('.lf-tile>button');
  await ready('.lf-episode');
  await capture('10-Episodes');
  await click('.lf-episode');
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
  await capture('11-Entertainment-player');
  await page.keyboard.press('Escape');
  await s.delay(500);
  await route('home');
  await click('.lf-hero button');
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
  await s.close();
  await s.launch();
  assert.equal((await s.api('getPlayerNotes')).length, 0);
  await s.api('setActiveProfile', 'a');
  assert.equal((await s.api('getPlayerNotes')).length, 1);
  console.log(
    'overflow',
    bounds.filter((b) => b.overflow.length)
  );
  assert.deepEqual(s.errors, []);
  fs.writeFileSync(p.join(dir, 'metrics.json'), JSON.stringify({ shots, bounds }, null, 2));
  await s.close();
});
