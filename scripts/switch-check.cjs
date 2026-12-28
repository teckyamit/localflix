// Renderer workflow, with external HTTP(S) requests denied and only disposable data.
const s = require('./qa-session.cjs');
const assert = require('node:assert/strict');
s.run(async () => {
  await require('./visual-fixtures.cjs')(s);
  await s.launch();
  const page = s.page;
  const remote = [];
  await page.route(/^https?:\/\//, (route) => {
    const u = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(u.hostname)) return route.continue();
    remote.push(u.hostname);
    return route.abort();
  });
  const click = async (selector) =>
    page
      .locator(selector)
      .last()
      .evaluate((el) => el.click());
  const choose = async (name) =>
    page
      .getByText(name, { exact: true })
      .first()
      .evaluate((el) => el.click());
  const change = async (name) => {
    await click('.lf-avatar');
    await choose('Switch or manage profiles');
    await page.locator('.lf-content').waitFor({ state: 'detached' });
    await choose(name);
  };
  await choose('Study');
  await page.locator('.lf-resume').waitFor();
  assert.equal(await page.locator('.lf-hero').count(), 0);
  await choose('My courses');
  await choose('Organize courses');
  await page.locator('.lf-content select').first().selectOption('single');
  await choose('Apply organization');
  await page.locator('.lf-course').first().waitFor();
  await click('.lf-rail a[href="#/home"]');
  await click('.lf-resume .primary');
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 54.5);
  const id = await page
    .locator('video')
    .evaluate((v) => decodeURIComponent(v.currentSrc.split('/').pop()));
  await change('Entertainment');
  await page.locator('.lf-hero button').first().waitFor();
  assert.equal(await page.locator('video,.lf-queue,.lf-rail,.lf-course').count(), 0);
  assert.equal(await s.api('getProgress', id), null);
  const shelf = page
    .locator('.lf-row')
    .filter({ has: page.getByText('Recommended for You', { exact: true }) });
  await shelf.waitFor();
  assert.doesNotMatch(await shelf.innerText(), /Lecture|Design Foundations/);
  const row = page
    .locator('.lf-row')
    .filter({ has: page.getByText('Recently Added', { exact: true }) });
  await row.locator('button[title="Next items"]').evaluate((el) => el.click());
  await s.delay(800);
  assert(await row.locator(':scope > div').evaluate((el) => el.scrollLeft > 0));
  await click('.lf-hero button');
  await page.locator('dialog[open]').waitFor();
  const title = await page.locator('dialog h1').innerText();
  await choose('+ My List');
  await page.locator('dialog').getByText('Remove from My List').waitFor();
  await click('dialog [aria-label="Close"]');
  await click('.lf-header nav a[href="#/list"]');
  await page.locator('.lf-posters .lf-tile').first().waitFor();
  assert.equal(await page.locator('.lf-posters .lf-tile').count(), 1);
  assert.equal(
    (await page.locator('.lf-posters .lf-tile>button').getAttribute('title')).toLowerCase(),
    title.toLowerCase()
  );
  await page.getByPlaceholder('Filter by title or genre').fill('no matches here');
  await page.getByText('No matching titles.').waitFor();
  await change('Study');
  await page.locator('.lf-resume').waitFor();
  assert((await s.api('getProgress', id)).lastPosition >= 54.5);
  assert.equal(await page.locator('.lf-hero,.lf-posters').count(), 0);
  await s.api('addPlayerBookmark', {
    videoId: id,
    timestamp: 71,
    title: 'Review this',
    category: 'Revision',
  });
  await s.api('addPlayerNote', { videoId: id, timestamp: 42, content: 'समीक्षा', tags: [] });
  await choose('Revision');
  await page.waitForFunction(() => document.querySelectorAll('.lf-tools .lf-time').length === 2);
  await page.getByPlaceholder('Search entries').fill('Review');
  await page.waitForFunction(() => document.querySelectorAll('.lf-tools .lf-time').length === 1);
  await click('.lf-tools .lf-time');
  await page.waitForFunction((id) => {
    const v = document.querySelector('video');
    return v?.currentSrc.includes(id) && v.currentTime >= 70.9 && v.currentTime < 75;
  }, id);
  console.log('Combined revision entries, filter and bookmark jump passed');
  assert.deepEqual(s.errors, []);
  assert.deepEqual(remote, []);
  console.log(
    'Organization preview, switch during playback, isolated recommendations, carousel, details, My List, filtering, resume and offline renderer passed'
  );
});
