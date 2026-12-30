const s = require('./qa-session.cjs'),
  { copyAccepted, accepted } = require('./preview-study.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict');
const { hash, inspect } = require('./reconciliation.cjs');
const { api, delay } = s;
const course = 'Computer Networks',
  renamed = 'CN Exam Preparation',
  dir = path.join(s.media, course);
const find = (name) => s.page.getByText(name, { exact: true }).first();
const sidebar = (name) => s.page.locator('aside').getByText(name, { exact: true }).first();
const shot = async (name) => s.page.screenshot({ path: path.join(s.root, name + '.png') });
const route = async (hash) => {
  await s.page.evaluate((h) => {
    location.hash = h;
  }, hash);
  await delay(350);
};
async function until(f) {
  for (let i = 0; i < 100; i++) {
    if (await f()) return;
    await delay(250);
  }
  throw Error('Timeout ' + String(f).slice(0, 150));
}
async function open() {
  await s.launch();
  s.page.setDefaultTimeout(20000);
  await s.page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.abort());
  await find('Study').click();
  await s.page.locator('aside').waitFor();
}
const file = (n) => path.join(dir, 'Lecture ' + n + '.mp4');
const add = (n) =>
  fs.copyFileSync(path.join(s.root, 'generated.mp4'), file(n), fs.constants.COPYFILE_EXCL);
const list = async (id) => api('getPlaylistById', id);
const ids = async (id) => (await list(id)).videos.map((x) => x.videoId);
const order = async (id) =>
  (await list(id)).videos.map((x) => Number(path.basename(x.video.filePath).match(/\d+/)[0]));
const linked = async (f) =>
  (await api('getPlaylists')).filter((p) => p.studySource?.folderId === f);
async function edit() {
  await s.page
    .getByTitle('Rename Playlist', { exact: true })
    .or(s.page.getByText('Edit Playlist', { exact: true }))
    .first()
    .click();
  await find('Edit Playlist Details').waitFor();
  return s.page
    .locator('div')
    .filter({ has: s.page.getByRole('heading', { name: 'Edit Playlist Details' }) })
    .last();
}
async function matrix(label) {
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1536, 864],
    [1600, 900],
    [1920, 1080],
  ]) {
    await s.page.setViewportSize({ width, height });
    await delay(160);
    const data = await s.page.evaluate(() => ({
      width: innerWidth,
      sidebar: document.querySelector('aside')?.clientWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      bad: [...document.querySelectorAll('main,aside,button')]
        .filter(
          (el) =>
            el.clientWidth > 0 &&
            el.scrollWidth > el.clientWidth + 3 &&
            el.getBoundingClientRect().width > 100
        )
        .map((e) => e.tagName)
        .slice(0, 4),
      broken: [...document.images].filter((i) => i.complete && i.currentSrc && !i.naturalWidth)
        .length,
    }));
    console.log(label, JSON.stringify(data));
    assert(data.overflow <= 2);
    await shot(label + width);
  }
  await s.page.setViewportSize({ width: 1536, height: 864 });
}
s.run(async () => {
  const fingerprint = hash(accepted),
    before = copyAccepted(s.user);
  fs.mkdirSync(dir, { recursive: true });
  cp.execFileSync(
    s.ffmpeg,
    [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=256x144:rate=5',
      '-t',
      '100',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-pix_fmt',
      'yuv420p',
      path.join(s.root, 'generated.mp4'),
    ],
    { windowsHide: true }
  );
  [5, 3, 2, 10, 1].forEach(add);
  await open();
  await route('/library');
  const original = await api('getPlaylists');
  assert.equal(original.length, 3);
  await shot('01-library');
  await s.pick(dir);
  await find('Add Folder Target').click();
  await sidebar(course).waitFor();
  await shot('02-created');
  const folder = (await api('getFolders')).find((f) => f.path === dir);
  const f = folder.id;
  await until(async () => (await linked(f))[0]?.videos.length === 5);
  assert.equal((await linked(f)).length, 1);
  const id = (await linked(f))[0].id;
  await api('toggleFolderWatcher', f, false);
  await matrix('Library');
  await sidebar(course).click();
  await find('Start Learning').waitFor();
  assert.deepEqual(await order(id), [1, 2, 3, 5, 10]);
  await shot('03-natural');
  console.log('Sidebar and natural order passed');
  const modal = await edit();
  await modal.locator('input[type=text]').fill(renamed);
  await modal.locator('textarea').fill('Final review');
  await shot('04-controls');
  await find('Save Changes').click();
  await sidebar(renamed).waitFor();
  const scan = async () => assert.equal((await api('rescanFolder', f)).success, true);
  await scan();
  await s.close();
  await open();
  await sidebar(renamed).click();
  assert.equal((await list(id)).description, 'Final review');
  const old = await ids(id);
  const [one, two, three, five, ten] = old;
  await api('saveProgress', one, 15, 100);
  add(4);
  await scan();
  assert.deepEqual(await order(id), [1, 2, 3, 4, 5, 10]);
  assert.equal((await api('getProgress', one)).lastPosition, 15);
  await api('removeVideoFromPlaylist', { playlistId: id, videoId: three });
  await scan();
  assert((await api('getLibrary')).some((v) => v.id === three));
  assert.deepEqual(await order(id), [1, 2, 4, 5, 10]);
  const four = (await ids(id))[2];
  await api('updatePlaylistOrder', {
    playlistId: id,
    videoOrders: [one, five, two, four, ten].map((videoId, order) => ({ videoId, order })),
  });
  add(6);
  await scan();
  assert.deepEqual(await order(id), [1, 5, 2, 4, 10, 6]);
  await edit();
  await find('Auto-sync with Source Folder').click();
  await until(async () => !(await list(id)).studySource.autoSync);
  await find('Cancel').click();
  add(7);
  await scan();
  assert.deepEqual(await order(id), [1, 5, 2, 4, 10, 6]);
  assert((await api('getLibrary')).some((v) => v.filePath === file(7)));
  await edit();
  await find('Auto-sync with Source Folder').click();
  await until(async () => (await ids(id)).length === 7);
  await find('Cancel').click();
  await matrix('Playlist');
  console.log('Rename, description, restart, exclusion, reorder, disable and re-enable passed');
  await s.page
    .getByText(/^(Start Learning|Resume Lesson|Continue Course)$/)
    .first()
    .click();
  const playing = async (id) =>
    s.page.waitForFunction(
      (id) => {
        const v = document.querySelector('video');
        return v?.currentSrc.includes(id) && v.currentTime > 0 && !v.paused;
      },
      id,
      { timeout: 25000 }
    );
  await playing(one);
  await s.page.getByTitle('Course Outline & Lessons').evaluate((button) => button.click());
  await delay(350);
  await shot('05-up-next');
  await s.page.getByTitle('Course Outline & Lessons').evaluate((button) => button.click());
  await s.page.locator('video').evaluate((v) => {
    v.currentTime = v.duration * 0.6;
  });
  await s.page.getByTitle('Next Video (Shift + →)').evaluate((button) => button.click());
  await playing(five);
  const progress = async () => (await api('getProgress', one))?.lastPosition;
  await until(async () => Math.abs((await progress()) - 60) < 3);
  console.log('Seek and immediate next', await progress());
  await s.page.getByTitle('Previous Video (Shift + ←)').evaluate((button) => button.click());
  await playing(one);
  await s.page.waitForFunction(() => document.querySelector('video').currentTime >= 59);
  await s.page.keyboard.press('Escape');
  await delay(600);
  await s.close();
  await open();
  assert(Math.abs((await progress()) - 60) < 5);
  assert.deepEqual(await order(id), [1, 5, 2, 4, 10, 6, 7]);
  console.log('Seek, previous and restart passed', await progress());
  await sidebar(renamed).click({ button: 'right' });
  await find('Delete Playlist').waitFor();
  await shot('06-delete-menu');
  let prompt = '';
  s.page.once('dialog', async (d) => {
    prompt = d.message();
    await d.accept();
  });
  await find('Delete Playlist').click();
  await until(async () => !(await linked(f)).length);
  assert.match(prompt, /progress/);
  add(8);
  await scan();
  await s.close();
  await open();
  assert.equal((await linked(f)).length, 0);
  await route('/library');
  const card = s.page.getByTitle(course, { exact: true }).first().locator('../../../..');
  const create = card.getByText('Create Playlist', { exact: true });
  await create.scrollIntoViewIfNeeded();
  await shot('07-recreate');
  await create.click();
  await sidebar(course).waitFor();
  assert.equal((await linked(f)).length, 1);
  const next = (await linked(f))[0];
  assert.notEqual(next.id, id);
  assert.deepEqual(await order(next.id), [1, 2, 3, 4, 5, 6, 7, 8, 10]);
  await api('toggleFolderWatcher', f, true);
  await delay(1800);
  add(9);
  await until(async () => (await ids(next.id)).length === 10);
  console.log('Confirmed delete, suppression, explicit recreation and watcher passed');
  const digital = (await api('getFolders')).find(
    (f) => f.name.toLowerCase() === 'digital electronics'
  );
  await api('createFolderPlaylist', digital.id);
  assert.equal((await linked(digital.id))[0].videos.length, 62);
  assert.deepEqual(s.errors, []);
  await s.close();
  const after = inspect(path.join(s.user, 'database.db'));
  for (const table of [
    'Playlist',
    'PlaylistVideo',
    'WatchHistory',
    'Favorite',
    'VideoTag',
    'Tag',
    'Profile',
  ]) {
    for (const [key, value] of before[table]) {
      // A pre-v3 playlist receives exactly one nullable column. Check every original field.
      const expected = table === 'Playlist' ? { courseState: null, ...value } : value;
      assert.deepEqual(after[table].get(key), expected, table);
    }
  }
  for (const table of ['Video', 'Folder'])
    for (const [key, row] of before[table]) {
      const v = after[table].get(key);
      assert(v);
      assert.equal(v.profileId, row.profileId);
      assert.equal(v.filePath ?? v.path, row.filePath ?? row.path);
    }
  assert.equal(hash(accepted), fingerprint);
  console.log(
    'All original playlist, order and history rows retained',
    Object.fromEntries(Object.entries(after).map(([name, rows]) => [name, rows.size]))
  );
});
