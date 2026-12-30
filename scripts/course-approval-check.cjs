'use strict';
// Use a closed copy containing the two manually reviewed courses. Never play on its source.
const s = require('./qa-session.cjs'),
  { copyLibrary } = require('./preview-study-sequence.cjs');
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
s.run(async () => {
  const { api, user, root } = s;
  fs.mkdirSync(user);
  copyLibrary(process.env.LOCALFLIX_QA_COPY, path.join(user, 'database.db'));
  await s.launch();
  const p = s.page,
    ask = [],
    shot = (name) => p.screenshot({ path: path.join(root, name + '.png') });
  let cancel = false;
  p.setDefaultTimeout(30000);
  p.on('dialog', async (d) => {
    ask.push(d.message());
    if (cancel) {
      cancel = false;
      await d.dismiss();
    } else await d.accept();
  });
  await p.getByText('Study', { exact: true }).first().click();
  const find = async (pattern) => (await api('getPlaylists')).find((v) => pattern.test(v.name));
  const open = async (list) => {
    await p.locator('aside').getByText(list.name, { exact: true }).first().click();
    await p
      .locator('[data-course-row="' + list.videos[0].videoId + '"]')
      .first()
      .waitFor();
  };
  const more = async (name) => {
    await p.getByText('More', { exact: true }).first().click();
    await p.locator('[data-context-menu]').getByText(name, { exact: true }).click();
  };
  const d = p.locator('dialog[open]').first(),
    button = (name) => d.getByRole('button', { name, exact: true }),
    click = (name) => button(name).click();
  const ready = () => d.locator('tbody tr').first().waitFor();
  const daa = await find(/daa/i),
    py = await find(/python/i);
  const state = (list) => JSON.parse(list.courseState).source;
  assert.equal(state(daa).entries.filter((e) => e.manual).length, 19);
  await open(daa);
  await more('Review Imported Sequence');
  await ready();
  assert.match(await d.innerText(), /77 accepted.*19 manual/);
  await shot('repair');
  await click('Apply Imported Course Order');
  await d.getByText('Course Sequence Import Completed').waitFor();
  await click('Close');
  const repaired = state(await find(/daa/i)),
    prior = state(daa);
  assert.deepEqual(
    repaired.entries.map((r) => r.local),
    prior.entries.map((r) => r.local)
  );
  assert.equal(repaired.entries.filter((r) => r.suggestion).length, 0);
  const order = await p
    .locator('[data-course-row]')
    .evaluateAll((rows) => rows.map((r) => r.dataset.courseRow));
  assert.deepEqual(order, repaired.entries.map((r) => r.local).filter(Boolean));
  const prev = order[4],
    next = order[5];
  assert.match(repaired.entries[4].title, /^1\.4\b/);
  assert.match(repaired.entries[5].title, /^1\.5\.1\b/);
  await p
    .locator('[data-course-row="' + prev + '"]')
    .getByRole('heading')
    .first()
    .dblclick();
  const playing = (id) =>
    p.waitForFunction((id) => {
      const v = document.querySelector('video');
      return v && v.currentSrc.includes(id) && !v.paused && v.currentTime > 0.05;
    }, id);
  await playing(prev);
  await p.getByTitle('Course Outline & Lessons').evaluate((b) => b.click());
  await s.delay(320);
  await shot('outline');
  await p.getByTitle('Course Outline & Lessons').evaluate((b) => b.click());
  await p.getByTitle('Next Video (Shift + →)').evaluate((b) => b.click());
  await playing(next);
  await p.keyboard.press('Escape');
  await p.locator('video').waitFor({ state: 'detached' });
  await more('Play Playlist');
  await playing(order[0]);
  await p.keyboard.press('Escape');
  await p.locator('video').waitFor({ state: 'detached' });
  await p.getByText('Random Lesson', { exact: true }).first().click();
  await p.waitForFunction((ids) => {
    const v = document.querySelector('video');
    return v && !v.paused && v.currentTime > 0.05 && ids.some((id) => v.currentSrc.includes(id));
  }, order);
  await p.keyboard.press('Escape');
  await p.locator('video').waitFor({ state: 'detached' });
  console.log('Play Playlist and Random Lesson verified');
  await more('Restore Previous Imported Order');
  await s.delay(650);
  assert.deepEqual(state(await find(/daa/i)), prior);
  console.log('DAA manual assignments, 1.4 to 1.5.1 and restore verified');
  await open(py);
  await more('Review Imported Sequence');
  await ready();
  assert.match(await d.innerText(), /83 accepted.*6 manual/);
  await click('Cancel');
  assert.equal((await find(/python/i)).courseState, py.courseState);
  // The real export has no pending suggestions. Change only the in-memory fixture to
  // exercise all review pages against the actual local Python filenames.
  const fixture = state(py).entries.map((r, i) => ({
    position: i + 1,
    title: r.title + ' workshop',
  }));
  const upload = async (rows) => {
    await d.locator('input[type=file]').setInputFiles({
      name: 'approval.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(rows)),
    });
    await ready();
  };
  const box = (i) => d.getByLabel('Approve row ' + i, { exact: true });
  const begin = async () => {
    await more('Replace Imported Sequence');
    await upload(fixture);
  };
  await begin();
  const count = async () => Number((await d.locator('span[aria-live]').innerText()).split(' ')[0]);
  const first = d.locator('tbody input:enabled').first();
  const label = await first.getAttribute('aria-label');
  const idx = Number(label.split(' ').at(-1));
  assert(await box(1).isDisabled());
  await p.evaluate(() => {
    window.tick = performance.now();
  });
  await box(idx).click();
  await d.getByText('Approved', { exact: true }).first().waitFor();
  console.log(
    'Check to rendered approval ms',
    await p.evaluate(() => performance.now() - window.tick)
  );
  assert(await box(idx).isChecked());
  await click('Next');
  await click('Previous');
  assert(await box(idx).isChecked());
  await box(idx).click();
  assert(!(await box(idx).isChecked()));
  await click('Select page');
  const pageCount = await count();
  assert(pageCount > 0);
  await click('Next');
  assert.equal(await count(), pageCount);
  await click('Previous');
  assert(await box(idx).isChecked());
  await box(idx).click();
  assert.equal(await count(), pageCount - 1);
  assert(
    await d.getByLabel('Select eligible suggestions on page').evaluate((el) => el.indeterminate)
  );
  await click('Clear selection');
  assert.equal(await count(), 0);
  const all = d.getByRole('button', { name: /Select all pages/ });
  await all.click();
  const total = await count();
  assert(total > pageCount);
  await d.getByRole('button', { name: /Requires Review/ }).click();
  assert.equal(await count(), total);
  await d.locator('section').evaluate((el) => {
    el.scrollTop = el.querySelector('table').offsetTop - el.offsetTop - 105;
  });
  await shot('selected');
  await click('All');
  for (let i = 1; i < 5; i++) {
    await click('Next');
    assert.equal(await count(), total);
  }
  cancel = true;
  await click('Accept selected');
  assert.equal(await count(), total);
  await click('Accept selected');
  await s.delay(200);
  assert.equal(await count(), 0);
  assert.match(await d.innerText(), new RegExp(total + ' approved by checkbox'));
  await click('Previous');
  await click('Previous');
  await click('Previous');
  await click('Previous');
  assert(await box(idx).isChecked());
  await shot('approved');
  await click('Cancel');
  assert.equal((await find(/python/i)).courseState, py.courseState);
  await begin();
  await all.click();
  await upload([{ title: '[Private video]' }, { title: 'Test' }]);
  assert.equal(await count(), 0);
  await upload([
    { position: '1', title: 'B' },
    { position: 1, title: 'A' },
  ]);
  assert(await button('Apply Imported Course Order').isDisabled());
  await upload(fixture);
  await all.click();
  await click('Accept selected');
  cancel = true;
  await click('Apply Imported Course Order');
  assert(await d.isVisible());
  assert.equal((await find(/python/i)).courseState, py.courseState);
  const start = Date.now();
  await click('Apply Imported Course Order');
  await d.getByText('Course Sequence Import Completed').waitFor();
  console.log('Apply to completion ms', Date.now() - start, 'eligible', total, 'page', pageCount);
  await click('Close');
  assert.equal(state(await find(/python/i)).entries.filter((r) => r.approved).length, total);
  await more('Review Imported Sequence');
  await ready();
  assert(await box(idx).isChecked());
  assert(await box(idx).isDisabled());
  await click('Cancel');
  assert(ask.some((x) => /eligible suggested matches/.test(x)));
  assert(ask.some((x) => /unresolved source entries/.test(x)));
  assert.deepEqual(s.errors, []);
  console.log(
    'Checkbox approval, filters, pagination, bulk confirmation, cancel, replace and persistence verified'
  );
});
