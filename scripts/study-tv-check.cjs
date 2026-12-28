const s = require('./qa-session.cjs'),
  { accepted, copyAccepted } = require('./preview-study.cjs');
const { hash } = require('./reconciliation.cjs'),
  assert = require('node:assert/strict'),
  path = require('node:path');
const { api, delay } = s;
s.run(async () => {
  const signature = hash(accepted),
    rows = copyAccepted(s.user);
  const start = performance.now();
  await s.launch();
  const startup = performance.now() - start;
  await api('updateSettings', { closeAction: 'exit' });
  const p = s.page;
  p.setDefaultTimeout(22000);
  await p.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.abort());
  const memory = async () => Math.round((await s.mem()).reduce((a, b) => a + b.kb, 0) / 1024);
  await delay(1500);
  const idle = await memory();
  await p.getByText('Entertainment', { exact: true }).first().click();
  await p.locator('aside').waitFor();
  const ent = (await api('getActiveProfile')).id;
  const lists = await api('getPlaylists');
  const expected = [...rows.Playlist.values()].filter((v) => v.profileId === ent);
  assert.deepEqual(lists.map((x) => x.id).sort(), expected.map((x) => x.id).sort());
  assert(lists.every((x) => !x.studySource));
  for (const x of lists)
    assert.deepEqual(
      x.videos.map((v) => v.videoId),
      [...rows.PlaylistVideo.values()]
        .filter((v) => v.playlistId === x.id)
        .sort((a, b) => a.order - b.order)
        .map((v) => v.videoId)
    );
  await p.evaluate(() => (location.hash = '/tv'));
  await p
    .getByText(/7 Series.*133 Episodes/)
    .first()
    .waitFor();
  const cards = p.getByTestId('tv-series-card');
  await cards.first().waitFor();
  console.log('TV overview', await cards.count(), lists.length);
  await p.screenshot({ path: path.join(s.root, 'TV.png') });
  await cards
    .filter({ hasText: /Money Heist/i })
    .first()
    .click();
  const season = p.getByLabel('Select season');
  const codes = () =>
    p.getByTestId('tv-episode-row').evaluateAll((rows) => rows.map((x) => x.dataset.episodeCode));
  for (const n of [2, 3, 4, 5, 1]) {
    await season.click();
    const opts = p.getByRole('option');
    assert.equal(await opts.count(), 5);
    await opts.nth(n - 1).click();
    await delay(350);
    const eps = await codes();
    assert(eps.length > 0);
    assert(eps.every((x, i) => x.startsWith('S0' + n + 'E') && (!i || x > eps[i - 1])));
    console.log('Season', n, eps.length);
  }
  const ep = p.locator('[data-episode-code="S01E13"]');
  await ep.scrollIntoViewIfNeeded();
  const play = performance.now();
  await ep.locator('[title]').first().click();
  const playing = async (old = '') =>
    p.waitForFunction(
      (url) => {
        const v = document.querySelector('video');
        return (
          v?.currentSrc &&
          v.currentSrc !== url &&
          !v.paused &&
          v.currentTime > 0 &&
          v.videoWidth > 0
        );
      },
      old,
      { timeout: 35000 }
    );
  const src = () => p.locator('video').evaluate((v) => v.currentSrc);
  await playing();
  const opening = performance.now() - play;
  await delay(650);
  const playback = await memory();
  const first = await src();
  await p.getByTitle('Up Next Queue').evaluate((button) => button.click());
  await delay(300);
  await p.screenshot({ path: path.join(s.root, 'TV-UpNext.png') });
  await p.getByTitle('Up Next Queue').evaluate((button) => button.click());
  await p.getByTitle('Select Audio Track').evaluate((button) => button.click());
  const menu = p.getByText(/Audio Tracks \(2\)/).locator('..');
  const buttons = menu.locator('button');
  await buttons.nth(1).waitFor();
  console.log('Tracks', await buttons.allTextContents());
  const change = performance.now();
  await buttons.nth(1).evaluate((button) => button.click());
  await playing(first);
  const audio = performance.now() - change;
  const second = await src();
  const next = performance.now();
  await p.getByTitle('Next Video (Shift + →)').evaluate((button) => button.click());
  await playing(second);
  const transition = performance.now() - next;
  const nextSrc = await src();
  const record = [...rows.Video.values()].find((v) => nextSrc.includes(v.id));
  assert(record && /S02E01|S02\.E01|S02 E01/i.test(record.filePath));
  console.log('TV passed', JSON.stringify({ startup, idle, opening, playback, audio, transition }));
  assert.deepEqual(s.errors, []);
  assert.equal(hash(accepted), signature);
});
