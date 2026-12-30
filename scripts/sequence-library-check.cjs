const s = require('./qa-session.cjs'),
  fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict'),
  { DatabaseSync } = require('node:sqlite');
const { api, root, user } = s;
const baseline = process.env.LOCALFLIX_RELEASE_DIR.endsWith('RC1');
function stats(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(db.prepare('pragma integrity_check').get().integrity_check, 'ok');
    assert.equal(db.prepare('pragma foreign_key_check').all().length, 0);
    return Object.fromEntries(
      [
        'Video',
        'Playlist',
        'PlaylistVideo',
        'Folder',
        'Favorite',
        'WatchHistory',
        'StudyOverride',
      ].map((k) => [k, db.prepare('select count(*) n from ' + k).get().n])
    );
  } finally {
    db.close();
  }
}
s.run(async () => {
  const src = process.env.LOCALFLIX_QA_COPY;
  assert(
    src && fs.existsSync(src) && !fs.existsSync(src + '-wal') && !fs.existsSync(src + '-journal')
  );
  fs.mkdirSync(user);
  const file = path.join(user, 'database.db');
  fs.copyFileSync(src, file, fs.constants.COPYFILE_EXCL);
  function preserved() {
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      return [
        'SELECT playlistId, videoId FROM PlaylistVideo ORDER BY 1,2',
        'SELECT * FROM WatchHistory ORDER BY id',
        'SELECT * FROM Favorite ORDER BY videoId',
        'SELECT * FROM StudyOverride ORDER BY rowid',
        'SELECT id,filePath FROM Video ORDER BY id',
        'SELECT id,path FROM Folder ORDER BY id',
      ].map((q) => db.prepare(q).all());
    } finally {
      db.close();
    }
  }
  const relationships = preserved();
  const before = stats(file);
  console.log('before', before, root);
  await s.launch();
  const p = s.page;
  p.setDefaultTimeout(22000);
  await p.getByText('Study', { exact: true }).first().click();
  const course = (await api('getPlaylists')).find(
    (x) => x.videos.length === 77 && /DAA|Abdul Bari/i.test(x.name)
  );
  assert(course);
  await p.locator('aside').getByText(course.name, { exact: true }).first().click();
  await p.getByText('More', { exact: true }).first().waitFor();
  if (baseline) {
    await p.getByLabel('Sort playlist items').first().click();
    await p.getByText('Learning Order (Sequential)', { exact: true }).last().click();
  } else {
    await p.getByText('More', { exact: true }).first().click();
    await p.getByText('Recalculate Learning Order', { exact: true }).click();
    await p
      .getByText(/numbered lessons detected/i)
      .first()
      .waitFor();
    const text = await p.locator('body').innerText();
    console.log(text.match(/.{0,10}numbered lessons detected.*/i)?.[0]);
    assert(!text.includes('Possible gaps:'));
    const badges = [...text.matchAll(/LESSON\s+(\d+(?:\.\d+)*)/gi)].map((m) => m[1]);
    console.log('badges', badges.length, badges.slice(0, 5), badges.slice(-6));
    assert(
      badges.length === 76 &&
        badges.includes('3.1') &&
        badges.includes('1.10.1') &&
        badges.includes('9.2') &&
        badges.indexOf('9.2') < badges.indexOf('10.1')
    );
  }
  await s.delay(500);
  await p.screenshot({ path: path.join(root, 'course.png') });
  if (!baseline) {
    await s.electronApp.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().startsWith('file:'))
        .setSize(1024, 768)
    );
    await s.delay(450);
    await p
      .locator('[data-course-row]')
      .nth(13)
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await p.screenshot({ path: path.join(root, 'narrow.png') });
    console.log(
      'narrow',
      await p.locator('main[data-study-table]').evaluate((el) => [el.clientWidth, el.scrollWidth])
    );
  }
  await s.close();
  const after = stats(file);
  console.log('after', after);
  assert.deepEqual(after, before);
  assert.deepEqual(preserved(), relationships);
  assert.deepEqual(s.errors, []);
});
