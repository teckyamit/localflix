const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const session = require('./qa-session.cjs');
const { root, media, api, mem, delay, errors, launch, close } = session;
async function play() {
  await session.page.evaluate(() => (location.hash = '/'));
  await session.page.getByText('Study', { exact: true }).first().click();
  await delay(700);
  await session.page.evaluate(() => (location.hash = '/library'));
  await session.page.getByText(/All Scanned Files/).click();
  await session.page
    .getByText(/^Lecture( 1)?$/)
    .first()
    .click();
  await session.page.getByText('Resume/Play Now').click();
  await session.page.waitForFunction(() => document.querySelector('video')?.currentTime > 0.05);
}
async function main() {
  const { original, item, folder, videos, primary, size, list } = await session.preparePlaylist();

  await api('renamePlaylist', { id: list.id, name: 'Saved lessons' });
  await api('updatePlaylistOrder', {
    playlistId: list.id,
    videoOrders: videos.map((v, i) => ({ videoId: v.id, order: 1 - i })),
  });
  assert.equal((await api('getPlaylistById', list.id)).videos[0].videoId, videos[1].id);
  const transfer = path.join(root, 'playlist.json');
  await session.electronApp.evaluate(({dialog}, filePath) => {
    dialog.showSaveDialog = async () => ({filePath,canceled:false});
    dialog.showOpenDialog = async () => ({filePaths:[filePath],canceled:false});
  }, transfer);
  assert((await api('exportPlaylist',list.id)).success);
  const imported = await api('importPlaylist');
  assert(imported.success);
  const copy = await api('getPlaylistById',imported.playlistId);
  assert.deepEqual(copy.videos.map(v=>v.videoId),[videos[1].id,videos[0].id]);
  assert(!copy.courseState);
  await api('deletePlaylist',imported.playlistId);
  console.log('Independent playlist JSON round trip passed');
  await api('toggleFavorite', item.id);
  assert((await api('universalSearch', 'Lecture')).totalResults >= 2);
  await api('saveProgress', item.id, 42, 150);
  const profile = await api('createProfile', { name: 'Test' });
  await api('updateProfile', { id: profile.id, name: 'Changed' });
  await api('setActiveProfile', profile.id);
  assert.equal((await api('getLibrary')).length, 0);
  assert.equal((await api('getPlaylists')).length, 0);
  await assert.rejects(api('getPlaylistById', list.id));
  assert.equal((await api('universalSearch', 'Lecture')).categories.videos.length, 0);
  await api('saveProgress', item.id, 88, 150);
  assert.equal(await api('getProgress', item.id), null);
  await api('setActiveProfile', original.id);
  assert.equal((await api('getProgress', item.id)).lastPosition, 42);
  await api('deleteProfile', profile.id);
  await play();
  await session.page.waitForFunction(() => document.querySelector('video').currentTime >= 42);
  console.log('playback', await mem());
  await session.page.screenshot({ path: path.join(root, 'player.png') });
  await session.page.keyboard.press('k');
  await session.page.waitForFunction(() => document.querySelector('video').paused);
  const volume = await session.page.locator('video').evaluate((el) => el.volume);
  await session.page.keyboard.press('ArrowDown');
  await session.page.waitForFunction(
    (before) => document.querySelector('video').volume < before,
    volume
  );
  await session.page.getByTitle('Playback speed', { exact: true }).click();
  await session.page.getByText('1.5x', { exact: true }).last().click();
  await session.page.waitForFunction(() => document.querySelector('video').playbackRate === 1.5);
  await session.page.keyboard.press('m');
  await session.page.waitForFunction(() => document.querySelector('video').muted);
  await session.page.keyboard.press('l');
  await session.page.waitForFunction(() => document.querySelector('video').currentTime >= 51);
  await session.page.keyboard.press('f');
  await session.page.waitForFunction(() => !!document.fullscreenElement);
  await session.page.keyboard.press('f');
  await session.page.waitForFunction(() => !document.fullscreenElement);
  await session.page.keyboard.press('k');
  await session.page.waitForFunction(() => !document.querySelector('video').paused);
  await delay(600);
  await session.page.keyboard.press('k');
  await delay(500);
  const progress = await api('getProgress', item.id);
  console.log('saved', progress.lastPosition);
  await close();
  await launch();
  assert.equal((await api('getSettings')).volume, 0.55);
  assert.equal((await api('getPlaylistById',list.id)).videos.length, 2);
  assert(progress.lastPosition >= 51);
  assert.equal((await api('getProgress', item.id)).lastPosition, progress.lastPosition);
  assert.equal((await api('getLibrary')).find((v) => v.id === item.id).favorites.length, 1);
  await play();
  await session.page.waitForFunction(
    (pos) => document.querySelector('video').currentTime >= pos,
    progress.lastPosition
  );
  console.log(
    'reopened position',
    await session.page.locator('video').evaluate((v) => v.currentTime)
  );
  await session.page.keyboard.press('k');
  await session.page.reload();
  await delay(800);
  await api('saveProgress', item.id, 149, 150);
  assert.equal((await api('getProgress', item.id)).completed, false);
  for(let i=0;i<3;i++)await api('recordTime',item.id,[[i*50,i*50+50]],50);
  await api('saveProgress',item.id,149,150);
  assert.equal((await api('getProgress', item.id)).completed, true);
  const offline = media + ' offline';
  fs.renameSync(primary, primary + '.missing');
  await delay(1300);
  assert.equal((await api('getLibrary')).length, 2);
  assert.equal((await fetch(await api('streamUrl', item.id))).status, 404);
  fs.renameSync(primary + '.missing', primary);
  await close();
  fs.renameSync(media, offline);
  await launch();
  await delay(2300);
  assert.equal((await api('rescanFolder', folder.id)).success, false);
  assert.equal((await api('getLibrary')).length, 2);
  assert.equal((await api('getPlaylistById',list.id)).videos.length, 2);
  assert.equal((await api('getProgress', item.id)).lastPosition, 149);
  fs.renameSync(offline, media);
  assert((await api('rescanFolder', folder.id)).success);
  assert((await api('deleteFolder', folder.id)).success);
  assert.equal((await api('getLibrary')).length, 0);
  assert.equal(fs.statSync(primary).size, size);
  assert((await api('undoRemoveFolder', folder.id)).success);
  assert.equal((await api('getProgress', item.id)).lastPosition, 149);
  assert.equal((await api('getPlaylistById',list.id)).videos.length, 2);
  await api('removeVideoFromPlaylist', { playlistId: list.id, videoId: item.id });
  await api('deletePlaylist', list.id);
  const remaining=await api('getPlaylists');
  assert.equal(remaining.length,1);
  assert.equal(remaining[0].studySource.folderId,folder.id);
  assert.equal(remaining[0].videos.length,2);
  await api('deletePlaylist',remaining[0].id);
  assert.equal((await api('getPlaylists')).length, 0);
  await api('resetApplication');
  assert.equal((await api('getLibrary')).length, 2);
  assert.equal((await api('getProgress', item.id)).lastPosition, 149);
  assert.deepEqual(errors, []);
  console.log('Packaged workflow passed');
}
session.run(main);
