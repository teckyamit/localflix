const s = require('./qa-session.cjs'),
  fs = require('fs'),
  path = require('path'),
  assert = require('node:assert/strict'),
  { DatabaseSync } = require('node:sqlite');
const { api, root, user } = s;
const baseline = process.env.LOCALFLIX_RELEASE_DIR.endsWith('Study-Sequence-Preview');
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
        'SELECT * FROM PlaylistVideo ORDER BY 1,2',
        'SELECT * FROM StudySource ORDER BY rowid',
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
  p.on('dialog', (d) => d.accept());
  await p.getByText('Study', { exact: true }).first().click();
  const input = process.env.LOCALFLIX_EXPORT,
    python = /telusko/i.test(input);
  const list = async () =>
    (await api('getPlaylists')).find(
      (x) =>
        x.videos.length === (python ? 102 : 77) &&
        (python ? /python/i : /daa|abdul bari/i).test(x.name)
    );
  const course = await list();
  assert(course);
  const open = async () => {
    s.page.setDefaultTimeout(30000);
    await s.page.locator('aside').getByText(course.name, { exact: true }).first().click();
    await s.page.locator('[data-course-row]').first().waitFor();
  };
  await open();
  const more = async (name) => {
    await s.page.getByText('More', { exact: true }).first().click();
    await s.page.locator('[data-context-menu]').getByText(name, { exact: true }).click();
  };
  const shot = async (name) => s.page.screenshot({ path: path.join(root, name + '.png') });
  const order = async () =>
    s.page.locator('[data-course-row]').evaluateAll((rows) => rows.map((r) => r.dataset.courseRow));
  const prior = await order();
  assert.equal(prior.length, course.videos.length);
  await more('Import Course Sequence');
  const start = Date.now();
  const dialog = p.locator('dialog[open]').first();
  await dialog.locator('input[type=file]').setInputFiles(input);
  await dialog.locator('tbody tr,[role=alert]').first().waitFor();
  console.log('Preview ms', Date.now() - start, (await dialog.innerText()).slice(0, 620));
  await shot('preview');
  if (!baseline) {
    await dialog.locator('tbody tr').first().locator('button').click();
    await dialog.locator('tbody select').waitFor();
    await dialog.locator('h2').click();
  }
  await dialog.getByText('Apply Imported Course Order', { exact: true }).click();
  if (!baseline) await dialog.getByText('Course Sequence Import Completed').waitFor();
  await s.delay(350);
  const saved = await list();
  console.log(
    'Saved',
    saved.courseState?.length,
    'changed',
    (await order()).filter((v, i) => v !== prior[i]).length,
    'dialog',
    await dialog.count()
  );
  if (saved.courseState) {
    const entries = JSON.parse(saved.courseState).source.entries;
    console.log('Rows', entries.length, 'matches', entries.filter((e) => e.local).length);
  }
  await shot('result');
  if (!baseline) {
    const report = async (kind, file) => {
      await s.electronApp.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ filePath, canceled: false });
      }, file);
      const d = s.page.locator('dialog[open]').first();
      await d.getByLabel('Report format').selectOption(kind);
      await d.getByText('Export Report', { exact: true }).click();
      for (let i = 0; i < 100 && !fs.existsSync(file); i++) await s.delay(80);
      assert(fs.statSync(file).size > 0);
      await d.locator('button:has-text("Export Report"):enabled').waitFor();
    };
    const json = path.join(root, 'comparison.json');
    await report('json', json);
    const full = JSON.parse(fs.readFileSync(json, 'utf8'));
    const { details, summary } = full;
    console.log('SUMMARY', JSON.stringify(summary));
    assert.equal(summary.matched, summary.correct + summary.moved);
    assert.equal(summary.source, python ? 124 : 84);
    assert.equal(summary.offline, prior.length);
    const after = await order();
    assert.equal(new Set(after).size, prior.length);
    const assigned = details.filter((d) => d.localId && d.index >= 0);
    assert.deepEqual(
      assigned.map((d) => d.localId),
      after.slice(0, assigned.length)
    );
    for (const d of details.filter((x) => x.localId)) {
      assert.equal(d.previous, prior.indexOf(d.localId) + 1);
      assert.equal(d.next, after.indexOf(d.localId) + 1);
    }
    assert.equal(
      summary.correct,
      assigned.filter((d) => prior.indexOf(d.localId) === after.indexOf(d.localId)).length
    );
    if (!python) {
      const matrix = assigned.find((d) => Number(d.sourcePosition) === 51);
      assert.match(matrix.localTitle, /matrix chain multiplication using dynamic/i);
      console.log('Matrix', matrix.previous, matrix.next);
    }
    for (const kind of ['missing', 'reordered', 'csv'])
      await report(kind, path.join(root, kind + '.csv'));
    for (const [tab, n] of [
      ['Missing Videos', summary.missing],
      ['Extra Offline Videos', summary.extra],
      ['Reordered Videos', summary.moved],
      ['Already Correct', summary.correct],
    ]) {
      await dialog.getByRole('button', { name: tab + ' (' + n + ')', exact: true }).click();
      assert.equal(await dialog.locator('tbody tr').count(), Math.min(n, 25));
      if (n && tab === 'Missing Videos') {
        assert((await dialog.getByText('Copy Link').count()) > 0);
        assert((await dialog.getByText('Open in Browser').count()) > 0);
      }
    }
    await dialog.getByText('Close', { exact: true }).click();
    await p.getByLabel('Sort playlist items').first().getByText('Imported Course Order').waitFor();
    await s.close();
    await s.launch();
    await s.page.getByText('Study', { exact: true }).first().click();
    await open();
    assert.deepEqual(await order(), after);
    await more('View Import Results');
    await s.page.getByText('Original import', { exact: true }).waitFor();
    const reopened = path.join(root, 'reopened.json');
    await report('json', reopened);
    const persisted = JSON.parse(fs.readFileSync(reopened, 'utf8'));
    assert.deepEqual(persisted.summary, summary);
    assert.deepEqual(persisted.details, details);
    await s.page.getByText('Current comparison', { exact: true }).click();
    await report('json', path.join(root, 'current.json'));
    const current = JSON.parse(fs.readFileSync(path.join(root, 'current.json'), 'utf8'));
    assert.equal(current.summary.moved, 0);
    console.log('Saved positions, history and current report verified');
  }
  await s.close();
  assert.deepEqual(stats(file), before);
  assert.deepEqual(preserved(), relationships);
  assert.deepEqual(s.errors, []);
});
