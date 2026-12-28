const s = require('./qa-session.cjs'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
s.run(async () => {
  const { api } = s;
  const { folder, primary } = await s.preparePlaylist();
  const p = s.page;
  const linked = async () => (await api('getPlaylists')).find((p) => p.studySource);
  const source = await linked();
  await api('toggleFolderWatcher', folder.id, false);
  await p.getByText('Study', { exact: true }).first().click();
  await p.locator('aside').getByText(source.name, { exact: true }).click();
  await p.getByText('Start Learning', { exact: true }).first().click();
  await p.waitForFunction(() => document.querySelector('video')?.currentTime > 0.2);
  const video = p.locator('video');
  const snapshot = await video.evaluate((v) => {
    v.dataset.testMarker = 'initial';
    v.addEventListener('loadstart', () => (v.dataset.restarted = 'yes'));
    return { url: v.currentSrc, t: v.currentTime };
  });
  const to = path.join(s.media, 'Lecture 3.mp4');
  fs.copyFileSync(primary, to);
  // Simulate a scanner metadata cache hit so playback does not defer thumbnail generation.
  const { DatabaseSync } = require('node:sqlite');
  assert(path.basename(s.root).startsWith('LocalFlix-QA-'));
  const db = new DatabaseSync(path.join(s.user, 'database.db'));
  db.prepare(
    "INSERT INTO Video(id,profileId,title,filePath,folderId,codec,duration,resolution,size,dateModified,thumbnail) SELECT 'cached3',profileId,'Lecture 3',?,folderId,codec,duration,resolution,size,?,thumbnail FROM Video WHERE filePath=?"
  ).run(to, Math.round(fs.statSync(to).mtimeMs), primary);
  db.close();
  const r = await api('rescanFolder', folder.id);
  assert.equal(r.success, true);
  await s.delay(850);
  const state = await video.evaluate((v) => ({
    url: v.currentSrc,
    t: v.currentTime,
    marker: v.dataset.testMarker,
    restarted: v.dataset.restarted,
  }));
  assert.equal(state.url, snapshot.url);
  assert.equal(state.marker, 'initial');
  assert(!state.restarted);
  assert(state.t > snapshot.t);
  const after = await linked();
  assert.equal(after.videos.length, 3);
  const i = after.videos.findIndex((x) => state.url.includes(x.videoId));
  assert(i >= 0);
  console.log('No restart', snapshot.t, state.t, 'current index', i);
  const next = after.videos[i + 1];
  assert(next);
  assert.equal(next.video.filePath, to);
  await p.getByTitle('Next Video (Shift + →)').evaluate((b) => b.click());
  await p.waitForFunction(
    (id) => document.querySelector('video')?.currentSrc.includes(id),
    next.videoId,
    { timeout: 14000 }
  );
  console.log('Refreshed queue passed');
  assert.deepEqual(s.errors, []);
});
