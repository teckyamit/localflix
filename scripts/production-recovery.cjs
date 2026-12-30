'use strict';
// All renames, scan interruptions and file writes use generated media in a fresh temp profile.
const s = require('./qa-session.cjs');
const { api, delay } = s;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

s.run(async () => {
  const { original, primary, item, folder, list, videos } = await s.preparePlaylist();
  assert(path.basename(s.root).startsWith('LocalFlix-QA-'));
  assert(fs.realpathSync(primary).startsWith(fs.realpathSync(s.media) + path.sep));
  const other = (await api('getProfiles')).find((p) => p.id !== original.id);
  const digest = () => createHash('sha256').update(fs.readFileSync(primary)).digest('hex');
  const before = digest();
  await api('toggleFolderWatcher', folder.id, false);
  await api('saveProgress', item.id, 65, 150);
  await api('toggleFavorite', item.id);
  async function retained() {
    const clips = await api('getLibrary');
    const current = clips.find((v) => v.id === item.id);
    assert.equal(current.filePath, primary);
    assert.equal(current.favorites.length, 1);
    assert.equal((await api('getProgress', item.id)).lastPosition, 65);
    const playlist = await api('getPlaylistById', list.id);
    assert.deepEqual(
      playlist.videos.map((v) => v.videoId),
      videos.map((v) => v.id)
    );
  }
  await retained();
  fs.renameSync(primary, primary + '.offline');
  assert((await api('availability')).includes(item.id));
  await retained();
  const report = await api('runHealthDiagnostics');
  const issue = 'missing_' + item.id;
  assert.equal(report.issues.find((x) => x.id === issue).autoFixable, false);
  await api('executeHealthRepair', { issueIds: [issue], action: 'repair' });
  await retained();
  console.log('Renamed file, diagnosis, safe repair and retention passed');
  fs.renameSync(s.media, s.media + ' offline');
  assert.equal((await api('rescanFolder', folder.id)).success, false);
  await retained();
  fs.renameSync(s.media + ' offline', s.media);
  fs.renameSync(primary + '.offline', primary);
  assert.equal(digest(), before);
  for (let i = 0; i < 32; i++) {
    fs.copyFileSync(primary, path.join(s.media, 'Extra ' + i + '.mp4'), fs.constants.COPYFILE_EXCL);
  }
  let finished = false;
  const scan = api('rescanFolder', folder.id).finally(() => {
    finished = true;
  });
  let status;
  for (let i = 0; i < 200 && !finished; i++) {
    status = await api('getScanStatus');
    if (status.status === 'GENERATING_THUMBNAILS') break;
    await delay(60);
  }
  console.log('Pre-interruption', status.status);
  assert.equal(status.status, 'GENERATING_THUMBNAILS');
  assert((await api('pauseScan')).success);
  await api('setActiveProfile', other.id);
  assert((await api('getLibrary')).every((v) => v.profileId === other.id));
  assert.equal(await api('getProgress', item.id), null);
  assert((await api('cancelScan')).success);
  assert.equal((await scan).success, false);
  await api('setActiveProfile', original.id);
  await retained();
  await s.close();
  await s.launch();
  await api('setActiveProfile', original.id);
  await retained();
  assert((await api('rescanFolder', folder.id)).success);
  await retained();
  assert.equal((await api('getLibrary')).length, 34);
  assert.equal(digest(), before);
  assert.deepEqual(s.errors, []);
  console.log(
    'Simulated drive loss, interrupted scan, restart and rescan retained favorites, history, paths and playlist IDs'
  );
});
