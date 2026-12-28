const s = require('./qa-session.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { api, choose } = s;
s.run(async () => {
  const { original, item, primary, folder, list } = await s.preparePlaylist();
  const movie = (await api('getProfiles')).find((p) => p.id !== original.id);
  const another = await api('createProfile', { name: 'Workspace 3', kind: 'study', avatar: '🎬' });
  assert.equal(another.kind, 'study');
  await api('updateProfile', { id: another.id, name: 'New classroom' });
  assert.equal((await api('getProfiles')).find((p) => p.id === another.id).kind, 'study');
  await api('saveProgress', item.id, 31, 150);
  await api('updateSettings', { autoPlayNext: false, playbackSpeed: 1.5, theme: 'midnight' });
  await api('addSearchHistory', { query: 'network', count: 2 });
  const note = await api('addPlayerNote', {
    videoId: item.id,
    timestamp: 31,
    content: 'एक नया नोट',
    tags: [],
  });
  const mark = await api('addPlayerBookmark', {
    videoId: item.id,
    timestamp: 40,
    title: 'Important',
    category: 'Revision',
  });
  await api('editBookmark', mark.id, 'Updated', 'Description');
  assert.equal((await api('getPlayerBookmarks', item.id))[0].title, 'Updated');
  await api('updatePlayerNote', { id: note.id, updates: { content: 'Revised' } });
  await api(
    'recordTime',
    item.id,
    [
      [0, 10],
      [5, 15],
    ],
    10
  );
  assert.equal(
    Object.values(await api('studyDays')).reduce((a, b) => a + b, 0),
    10
  );
  fs.writeFileSync(path.join(path.dirname(primary), 'Lecture 1.md'), 'Synthetic notes');
  assert((await api('documents', item.id)).includes('Lecture 1.md'));
  for (const next of [movie, another]) {
    await api('setActiveProfile', next.id);
    assert.equal((await api('getPlayerNotes')).length, 0);
    assert.equal((await api('getPlayerBookmarks')).length, 0);
    assert.equal((await api('getSearchHistory')).length, 0);
    assert.equal((await api('getPlaylists')).length, 0);
    assert.deepEqual(await api('studyDays'), {});
    await assert.rejects(api('deletePlayerNote', note.id));
    await assert.rejects(api('deletePlayerBookmark', mark.id));
    await assert.rejects(api('documents', item.id));
    await assert.rejects(api('getPlaylistById', list.id));
    assert.equal((await fetch(await api('streamUrl', item.id))).status, 404);
    const other = await choose(s.media);
    assert.equal((await api('scanFolder', s.media)).count, 2);
    const same = (await api('getLibrary')).find((v) => v.filePath === primary);
    assert(same && same.id !== item.id);
    await api('saveProgress', same.id, 13, 150);
    await api('updateSettings', { autoPlayNext: true, playbackSpeed: 0.75, theme: 'dark' });
    assert.equal((await api('getProgress', same.id)).lastPosition, 13);
    assert.equal(await api('getProgress', item.id), null);
    assert.notEqual(folder.id, other.id);
  }
  await s.close();
  await s.launch();
  await api('setActiveProfile', original.id);
  const prefs = await api('getSettings');
  assert.equal(prefs.playbackSpeed, 1.5);
  assert.equal(prefs.theme, 'midnight');
  assert.equal(prefs.autoPlayNext, false);
  assert.equal((await api('getPlayerNotes'))[0].content, 'Revised');
  assert.equal((await api('getSearchHistory'))[0].query, 'network');
  assert.equal((await api('getProgress', item.id)).lastPosition, 31);
  await api('markLecture', item.id, 'complete');
  await api('saveProgress', item.id, 2, 150);
  assert.equal((await api('getProgress', item.id)).completed, true);
  await api('markLecture', item.id, 'incomplete');
  assert.equal((await api('getProgress', item.id)).completed, false);
  await api('markLecture', item.id, 'reset');
  assert.equal((await api('getProgress', item.id)).lastPosition, 0);
  assert.equal(await api('deletePlayerNote', note.id), true);
  assert.equal(await api('deletePlayerBookmark', mark.id), true);
  assert.deepEqual(s.errors, []);
  console.log(
    'Profile isolation, same-file playback, settings, mark, notes, resources, search and restart passed'
  );
});
