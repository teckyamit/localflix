const s = require('./qa-session.cjs'),
  fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict');
const { api, root, delay } = s;
s.run(async () => {
  console.log('root', root);
  const { folder, primary } = await s.preparePlaylist();
  await api('toggleFolderWatcher', folder.id, false);
  const dir = path.join(root, 'Course');
  fs.mkdirSync(dir);
  const add = (n) =>
    fs.copyFileSync(primary, path.join(dir, 'Lecture ' + n + '.mp4'), fs.constants.COPYFILE_EXCL);
  for (let i = 1; i <= 15; i++) add(i);
  const f = await s.choose(dir);
  await api('toggleFolderWatcher', f.id, false);
  assert((await api('scanFolder', dir)).success);
  const list = async () => (await api('getPlaylists')).find((v) => v.name === 'Course');
  const initial = await list();
  assert.equal(initial.videos.length, 15);
  const ids = Object.fromEntries(
    initial.videos.map((v) => [Number(v.video.title.split(' ').pop()), v.videoId])
  );
  const local = async () =>
    s.page.locator('[data-course-row]').evaluateAll((rows) => rows.map((r) => r.dataset.courseRow));
  const shot = (name) => s.page.screenshot({ path: path.join(root, name + '.png') });
  const open = async () => {
    const p = s.page;
    p.setDefaultTimeout(14000);
    p.on('dialog', (d) => d.accept());
    await p.getByText('Study', { exact: true }).first().click();
    await p.locator('aside').getByText('Course', { exact: true }).first().click();
    await p.locator('[data-course-row]').first().waitFor();
  };
  await open();
  const text = (name) => s.page.getByText(name, { exact: true }).first();
  const click = async (name) => text(name).click();
  const more = async (name) => {
    await click('More');
    await s.page.locator('[data-context-menu]').getByText(name, { exact: true }).click();
  };
  const row = (n) => s.page.locator('[data-course-row="' + ids[n] + '"]');
  const assertFirst = async (...positions) => {
    const expected = positions.map((n) => ids[n]);
    for (let i = 0; i < 55; i++) {
      if ((await local()).slice(0, expected.length).join() === expected.join()) return;
      await delay(130);
    }
    console.log(
      'Order',
      (await local()).map((id) => Object.keys(ids).find((k) => ids[k] === id))
    );
    assert.deepEqual((await local()).slice(0, expected.length), expected);
  };
  const sort = async (name) => {
    await s.page.getByLabel('Sort playlist items').first().click();
    await s.page.getByRole('option', { name, exact: true }).first().click();
  };
  const save = async () => {
    await click('Save Order');
    await text('Save Order').waitFor({ state: 'hidden' });
    await delay(300);
  };
  const playback = async (a, b) => {
    await row(a).getByRole('heading').first().dblclick();
    const playing = (id) =>
      s.page.waitForFunction(
        (id) => {
          const v = document.querySelector('video');
          return v && v.currentSrc.includes(id) && !v.paused && v.currentTime > 0.05;
        },
        id,
        { timeout: 18000 }
      );
    await playing(ids[a]);
    await s.page.getByTitle('Course Outline & Lessons').evaluate((b) => b.click());
    await delay(250);
    await shot('queue-' + a);
    await s.page.getByTitle('Course Outline & Lessons').evaluate((b) => b.click());
    await s.page.getByTitle('Next Video (Shift + →)').evaluate((b) => b.click());
    await playing(ids[b]);
    await s.page.getByTitle('Previous Video (Shift + ←)').evaluate((b) => b.click());
    await playing(ids[a]);
    if (a === 7) {
      await s.page.locator('video').evaluate((v) => {
        v.currentTime = v.duration - 0.6;
      });
      await playing(ids[b]);
      console.log('Imported auto-advance passed');
    }
    await s.page.keyboard.press('Escape');
    await s.page.locator('video').waitFor({ state: 'detached' });
    console.log('Playback passed', a, b);
  };
  await assertFirst(1, 2, 3);
  await more('Edit Custom Order');
  await row(15).getByLabel('Lesson actions').click();
  await click('Move to Position…');
  await s.page.getByRole('spinbutton').fill('3');
  await click('Move');
  await assertFirst(1, 2, 15);
  await shot('move');
  await save();
  await row(2).dragTo(row(1));
  await assertFirst(2, 1, 15);
  await click('Cancel');
  await assertFirst(1, 2, 15);
  console.log('Manual and drag passed');
  await playback(2, 15);
  const upload = async (name, data) => {
    const file = path.join(root, name);
    fs.writeFileSync(file, data);
    await s.page.locator('input[type=file][accept=".csv,.json"]').setInputFiles(file);
    await s.page.locator('dialog tbody tr').first().waitFor();
    console.log('Review', (await s.page.locator('dialog').innerText()).slice(0, 260));
  };
  const apply = async () => {
    await click('Apply Imported Course Order');
    await text('Course Sequence Import Completed').waitFor();
    await s.page.locator('dialog').getByText('Close', { exact: true }).click();
    await s.page.locator('dialog').waitFor({ state: 'hidden' });
    await delay(450);
  };
  const unchanged = (await list()).courseState;
  await more('Import Course Sequence');
  const fileInput = s.page.locator('input[type=file][accept=".csv,.json"]');
  await fileInput.setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await s.page.locator('dialog [role=alert]').waitFor();
  assert.match(await s.page.locator('dialog [role=alert]').innerText(), /malformed/i);
  await click('Cancel');
  await more('Import Course Sequence');
  await upload('cancel.csv', 'title\nLecture 2');
  await click('Cancel');
  assert.equal((await list()).courseState, unchanged);
  console.log('Malformed metadata and cancel passed');
  await more('Import Course Sequence');
  await upload(
    'order.csv',
    'playlist_index,video_title\n2,Lecture 4.2\n1,Lecture 7\n3,Lecture 1\n4,Different wording'
  );
  await shot('csv');
  const tr = s.page.locator('dialog tbody tr').nth(3);
  await tr.locator('button').click();
  await tr.locator('select').selectOption(ids[3]);
  await apply();
  await assertFirst(7, 1, 3);
  await playback(7, 1);
  await more('Review Imported Sequence');
  await s.page.locator('dialog tbody tr').first().waitFor();
  await click('Cancel');
  const historical = JSON.parse((await list()).courseState).report;
  assert(historical);
  add(4.2);
  assert((await api('rescanFolder', f.id)).success);
  ids['4.2'] = (await list()).videos.find((v) => v.video.title.includes('4.2')).videoId;
  await assertFirst(7, 4.2, 1, 3);
  assert.deepEqual(JSON.parse((await list()).courseState).report, historical);
  await more('View Import Results');
  await text('Original import').waitFor();
  assert.match(await s.page.locator('dialog').innerText(), /15 lessons/i);
  await click('Current comparison');
  assert.match(await s.page.locator('dialog').innerText(), /16 lessons/i);
  await s.page.locator('dialog').getByText('Close', { exact: true }).click();
  console.log('Missing entry matched, snapshot retained');
  await more('Recalculate Learning Order');
  await assertFirst(1, 2, 3, 4, 4.2, 5);
  await playback(4, 4.2);
  await sort('Custom Order');
  await assertFirst(1, 2, 15);
  assert.equal((await local()).at(-1), ids['4.2']);
  await more('Replace Imported Sequence');
  await upload(
    'order.json',
    JSON.stringify({ entries: [{ title: 'Lecture 9' }, { title: 'Lecture 8' }] })
  );
  await shot('json');
  await apply();
  await assertFirst(9, 8);
  await api('saveProgress', ids[12], 31, 150);
  await s.close();
  await s.launch();
  await open();
  await assertFirst(9, 8);
  await sort('Custom Order');
  await assertFirst(1, 2, 15);
  await click('Resume Lesson');
  await s.page.waitForFunction(
    (id) => {
      const v = document.querySelector('video');
      return v && v.currentSrc.includes(id) && v.currentTime >= 30;
    },
    ids[12],
    { timeout: 18000 }
  );
  console.log('Latest resume after reorder passed');
  await s.page.keyboard.press('Escape');
  await s.page.locator('video').waitFor({ state: 'detached' });
  await sort('Imported Course Order');
  await assertFirst(9, 8);
  await sort('Custom Order');
  await assertFirst(1, 2, 15);
  await sort('Learning Order (Sequential)');
  await assertFirst(1, 2, 3, 4, 4.2);
  await sort('Imported Course Order');
  await assertFirst(9, 8);
  await more('Copy Imported Order to Custom Order');
  await delay(500);
  await assertFirst(9, 8);
  await row(9).getByLabel('Lesson actions').click();
  await click('Move Down');
  await save();
  await assertFirst(8, 9);
  await sort('Imported Course Order');
  await assertFirst(9, 8);
  await more('Remove Imported Sequence');
  await assertFirst(1, 2, 3, 4, 4.2);
  await sort('Custom Order');
  await assertFirst(8, 9);
  const action = async (n, label) => {
    await row(n).getByLabel('Lesson actions').click();
    await click(label);
  };
  const search = s.page.locator('[data-course-filters] input').first();
  await search.fill('Lecture 15');
  await delay(500);
  assert.equal(await row(15).getAttribute('draggable'), 'false');
  await action(15, 'Move to Top');
  assert.equal(await text('Save Order').count(), 0);
  await search.fill('');
  await assertFirst(8, 9);
  await action(1, 'Move to Top');
  await assertFirst(1, 8, 9);
  await action(1, 'Move to Bottom');
  assert.equal((await local()).at(-1), ids[1]);
  await action(9, 'Move Up');
  await assertFirst(9, 8);
  await click('Cancel');
  await assertFirst(8, 9);
  await more('Reset Custom Order to Learning Order');
  await assertFirst(1, 2, 3, 4, 4.2);
  await more('Import Course Sequence');
  const large = Array.from({ length: 1000 }, (_, i) => ({ title: 'Lecture ' + (i + 1) }));
  await s.page.evaluate(() => {
    window.times = [performance.now()];
    window.clock = setInterval(() => window.times.push(performance.now()), 16);
  });
  await upload('large.json', JSON.stringify(large));
  console.log(
    '1k import renderer timer',
    await s.page.evaluate(() => {
      clearInterval(window.clock);
      const t = window.times.concat(performance.now());
      return {
        elapsed: t.at(-1) - t[0],
        ticks: t.length - 2,
        maxGap: Math.max(...t.slice(1).map((v, i) => v - t[i])),
      };
    })
  );
  await click('Cancel');
  assert.equal((await list()).videos.length, 16);
  assert.deepEqual(s.errors, []);
  console.log('Course workflow passed');
});
