// No production data. All catalog, file and watcher changes stay inside a new QA root.
const s = require('./qa-session.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { api, delay } = s;
async function until(check) {
  for (let n = 0; n < 160; n++) {
    if (await check()) return;
    await delay(125);
  }
  throw Error('Timeout waiting for ' + check.toString().slice(0, 130));
}
s.run(async () => {
  await require('./visual-fixtures.cjs')(s);
  const db = new DatabaseSync(path.join(s.user, 'database.db'));
  const fixture = [
    ['Movie A', 5, 'MOVIE'],
    ['Movie B', 3, 'MOVIE'],
    ['TV Episode A', 7, 'TV_SHOW'],
    ['Punjabi Song A', 150, 'MUSIC_VIDEO'],
    ['Punjabi Song B', 100, 'MOVIE'],
    ['Haryanvi Song A', 80, 'MUSIC_VIDEO'],
  ];
  const files = [];
  // Only generated Entertainment fixtures in this disposable userData.
  db.exec(
    "DELETE FROM Video WHERE profileId='b'; UPDATE Folder SET watcherEnabled=1 WHERE id='f4'"
  );
  const folder = path.join(s.media, 'Cinema');
  for (const [i, [name, count, type]] of fixture.entries()) {
    const file = path.join(folder, name + '.mp4');
    fs.copyFileSync(path.join(s.root, 'clip.mp4'), file);
    files.push(file);
    db.prepare(
      "INSERT INTO Video(id,profileId,folderId,filePath,title,mediaType,duration,thumbnail,genre) VALUES (?,'b','f4',?,?,?,150,?,'Drama')"
    ).run('c' + i, file, name, type, path.join(s.user, 'thumbnails', 'v' + (40 + i) + '.jpg'));
    db.prepare(
      "INSERT INTO WatchHistory(id,profileId,videoId,playCount,lastPosition,duration,lastWatched) VALUES (?,'b',?,?,35,150,?)"
    ).run('wh' + i, 'c' + i, count, Date.now());
  }
  db.close();
  await s.launch();
  const page = s.page;
  page.setDefaultTimeout(25000);
  await page
    .getByText('Entertainment', { exact: true })
    .first()
    .evaluate((el) => el.click());
  const row = page
    .locator('.lf-row')
    .filter({ has: page.getByText('Most Watched Movies & Shows', { exact: true }) });
  await row.waitFor();
  const order = ['TV Episode A', 'Movie A', 'Movie B'];
  const titles = () =>
    row.locator('.lf-tile>button').evaluateAll((nodes) => nodes.map((v) => v.title));
  assert.deepEqual(await titles(), order);
  assert.doesNotMatch(await page.locator('.lf-hero').innerText(), /Song/);
  assert.equal(await page.locator('.lf-row.wide').first().locator('.lf-tile').count(), 3);
  const stats = await api('getLibraryAnalytics');
  assert.equal(stats.moviesCount, 2);
  assert.equal(stats.tvShowsCount, 1);
  assert.equal(stats.mostWatchedVideo.title, order[0]);
  const auto = async () =>
    (await api('getAutoCollections')).find((r) => r.id === 'most_watched').videoIds;
  assert.deepEqual(await auto(), ['c2', 'c0', 'c1']);
  const search = async (q) =>
    (await api('universalSearch', q)).categories.videos.map((v) => v.id).sort();
  assert.deepEqual(await search('Punjabi'), ['c3', 'c4']);
  assert.deepEqual(await search('movies'), ['c0', 'c1']);
  assert.deepEqual(await search('tv shows'), ['c2']);
  console.log(
    'Cinema, scoped statistics, automatic ranking, TV and general music search passed',
    order
  );
  const route = async (name) => {
    await page.evaluate((n) => (location.hash = '/' + n), name);
    await delay(650);
  };
  await route('music');
  await page
    .getByText(/Punjabi Song A/i)
    .first()
    .waitFor();
  await route('home');
  await row.waitFor();
  const list = await api('createPlaylist', { name: 'Mixed selection' });
  await api('addVideosToPlaylist', { playlistId: list.id, videoIds: ['c0', 'c3', 'c2'] });
  await api('toggleFavorite', 'c0');
  await route('library');
  await page.evaluate(() => {
    window.confirm = (message) => {
      window.cancelledRemoval = message;
      return false;
    };
  });
  await page
    .getByTitle('Remove folder target safely')
    .first()
    .evaluate((el) => el.click());
  assert.match(await page.evaluate(() => window.cancelledRemoval), /playlist links/);
  assert.equal((await api('getFolders')).length, 1);
  console.log('Cancelled removal preserved the registered folder');
  await route('home');
  await row.waitFor();
  const retained = async () => {
    const clips = await api('getLibrary');
    assert.equal(clips.find((v) => v.id === 'c0').favorites.length, 1);
    assert.equal((await api('getProgress', 'c0')).lastPosition, 35);
    assert.equal((await api('getProgress', 'c0')).playCount, 5);
    assert.deepEqual(
      (await api('getPlaylistById', list.id)).videos.map((v) => v.video.id),
      ['c0', 'c3', 'c2']
    );
    assert.equal(clips.find((v) => v.id === 'c0').filePath, files[0]);
  };
  await retained();
  await api('updateMediaType', { id: 'c1', mediaType: 'MUSIC_VIDEO' });
  assert.deepEqual(await search('movies'), ['c0']);
  assert.deepEqual(await auto(), ['c2', 'c0']);
  await api('updateMediaType', { id: 'c1', mediaType: 'MOVIE' });
  await page.evaluate(() => {
    window.watchSignals = [];
    window.api.onWorkspaceChanged((id) => window.watchSignals.push(id));
  });
  await delay(900);
  fs.renameSync(files[0], files[0] + '.offline');
  await until(() => page.evaluate(() => window.watchSignals.includes('b')));
  await until(async () => (await titles()).length === 2);
  assert.deepEqual(await auto(), ['c2', 'c1']);
  await retained();
  assert((await api('availability')).includes('c0'));
  const report = await api('runHealthDiagnostics');
  assert.equal(report.issues.find((x) => x.id === 'missing_c0').autoFixable, false);
  await api('executeHealthRepair', {
    issueIds: ['missing_c0', 'empty_folder_f4', 'playlist_' + list.id],
    action: 'repair',
  });
  await retained();
  console.log(
    'Cache invalidation, unlink, missing mixed-list, favorite and history retention passed'
  );
  await api('toggleFolderWatcher', 'f4', false);
  await route('movies');
  await page
    .locator('.lf-posters button[title="Movie B"]')
    .first()
    .evaluate((el) => el.click());
  await page
    .locator('dialog .lf-btn')
    .first()
    .evaluate((el) => el.click());
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 35.1);
  await page.locator('video').evaluate((v) => v.pause());
  await delay(150);
  await page.locator('video').evaluate((v) => v.play());
  await delay(300);
  await page.keyboard.press('Escape');
  await page.locator('video').waitFor({ state: 'detached' });
  assert.equal((await api('getProgress', 'c1')).playCount, 4);
  console.log('One playback start counted across pause and resume');
  fs.renameSync(folder, folder + ' offline');
  assert.equal((await api('rescanFolder', 'f4')).success, false);
  await retained();
  fs.renameSync(folder + ' offline', folder);
  fs.renameSync(files[0] + '.offline', files[0]);
  for (let i = 0; i < 24; i++)
    fs.copyFileSync(files[0], path.join(folder, 'Auxiliary ' + i + '.mp4'));
  const scan = api('rescanFolder', 'f4');
  await until(async () => (await api('pauseScan')).success);
  await api('setActiveProfile', 'a');
  assert((await api('getLibrary')).every((v) => v.profileId === 'a'));
  assert.equal(await api('getProgress', 'c0'), null);
  assert((await api('cancelScan')).success);
  assert.equal((await scan).success, false);
  await api('setActiveProfile', 'b');
  await retained();
  assert((await api('getLibrary')).every((v) => v.profileId === 'b'));
  console.log('Simulated drive loss, active scan profile switch and interruption passed');
  await s.close();
  await s.launch();
  await api('setActiveProfile', 'b');
  await retained();
  assert.deepEqual(s.errors, []);
  console.log('Restart retained original IDs, favorites, history, mixed playlist and paths');
});
