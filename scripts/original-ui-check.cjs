// Synthetic verification & screenshot capture for the restored original LocalFlix UI (v1.1.1).
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const s = require('./qa-session.cjs');
const fixtures = require('./visual-fixtures.cjs');

const outDir = path.join(s.root, 'original-ui-validation');
fs.mkdirSync(outDir, { recursive: true });

s.run(async () => {
  await s.launch();
  const external = [];
  await s.page.route(/^https?:\/\//, (route) => {
    const url = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(url.hostname)) return route.continue();
    external.push(url.hostname);
    return route.abort();
  });
  const profiles = await s.api('getProfiles');
  assert.equal(profiles.length, 2, 'Must preserve exactly 2 profiles');
  const study = profiles.find((p) => p.kind === 'study');
  const ent = profiles.find((p) => p.kind === 'entertainment');
  assert(study && ent, 'Both Study and Entertainment profiles required');
  await s.api('updateSettings', {
    dontShowQuickStart: true,
    closeAction: 'exit',
    onboardingCompleted: true,
  });
  await s.page.reload();
  await s.page.getByText('Study', { exact: true }).first().waitFor({ timeout: 10000 });

  // Seed isolated synthetic media using existing visual fixtures generator
  const seeded = fixtures.create ? await fixtures.create(s.media) : null;
  if (!seeded) {
    // Fallback minimal synthetic fixture set using ffmpeg-static
    const cp = require('node:child_process');
    const entDir = path.join(s.media, 'Entertainment');
    const studyDir = path.join(s.media, 'StudyCourse');
    fs.mkdirSync(entDir, { recursive: true });
    fs.mkdirSync(studyDir, { recursive: true });
    const makeClip = (dest, color, secs) => {
      cp.execFileSync(
        s.ffmpeg,
        [
          '-y',
          '-v',
          'error',
          '-f',
          'lavfi',
          '-i',
          `color=c=${color}:s=480x270:r=12`,
          '-t',
          String(secs),
          '-c:v',
          'libx264',
          '-pix_fmt',
          'yuv420p',
          '-preset',
          'ultrafast',
          dest,
        ],
        { windowsHide: true }
      );
    };
    makeClip(path.join(entDir, 'Sample.Movie.2024.1080p.WEB-DL.x264.mkv'), 'navy', 6);
    makeClip(path.join(entDir, 'Cascade.S01E01.720p.mp4'), 'teal', 6);
    makeClip(path.join(entDir, 'Acoustic_Song_Official_Video.mp4'), 'purple', 6);
    makeClip(path.join(studyDir, 'Lecture_01_Introduction_720p.mp4'), 'darkgreen', 6);
    makeClip(path.join(studyDir, 'Lecture_02_Fundamentals_720p.mp4'), 'slateblue', 6);

    await s.api('setActiveProfile', ent.id);
    const ef = await s.choose(entDir);
    await s.api('scanFolder', entDir);
    assert((await s.api('getLibrary')).length >= 3, 'Entertainment scan failed');
    await s.api('setActiveProfile', study.id);
    await s.choose(studyDir);
    await s.api('scanFolder', studyDir);
    assert((await s.api('getLibrary')).length >= 2, 'Study scan failed');
    assert(ef.id);
  }

  await s.page.setViewportSize({ width: 1600, height: 900 });
  const shot = async (name) => {
    await s.delay(600);
    await s.page.screenshot({ path: path.join(outDir, name + '.png') });
  };

  // Profile Selection
  await s.page.evaluate(() => {
    location.hash = '/';
  });
  await s.page.getByText('Select Your Workspace').waitFor({ timeout: 10000 });
  await shot('01-Profile-Selection');

  // Study Profile original UI
  await s.page
    .getByText('Study', { exact: true })
    .first()
    .evaluate((el) => el.click());
  await s.page.locator('aside').waitFor({ timeout: 10000 });
  assert(
    (await s.page.locator('aside').innerText()).includes('LOCALSTUDY'),
    'Original Study sidebar missing'
  );
  await shot('02-Study-Home');
  const change = async (name, target, count) => {
    await s.page.getByTestId('sidebar-profile-trigger').click();
    await s.page.getByRole('menuitem', { name }).click();
    await s.page.waitForFunction(
      async (id) => (await window.api.getActiveProfile())?.id === id,
      target.id
    );
    const items = await s.api('getLibrary');
    assert.equal(items.length, count);
    assert(items.every((v) => v.profileId === target.id));
  };
  await change(/Entertainment/, ent, 3);
  await change(/Study/, study, 2);
  console.log('Profile round trip with external requests blocked passed');

  for (const [route, file] of [
    ['/learning-hub', '03-Learning-Hub'],
    ['/playlists', '04-Study-Playlists'],
    ['/library', '05-Study-Library'],
    ['/search', '06-Study-Search'],
    ['/statistics', '07-Study-Statistics'],
    ['/settings', '08-Settings'],
  ]) {
    await s.page.evaluate((r) => {
      location.hash = r;
    }, route);
    await shot(file);
  }

  // Entertainment Profile original UI
  await s.page.evaluate(() => {
    location.hash = '/';
  });
  await s.page
    .getByText('Entertainment', { exact: true })
    .first()
    .evaluate((el) => el.click());
  await s.page.locator('aside').waitFor({ timeout: 10000 });
  assert(
    (await s.page.locator('aside').innerText()).includes('LOCALFLIX'),
    'Original Entertainment sidebar missing'
  );
  await shot('09-Entertainment-Home');

  for (const [route, file] of [
    ['/movies', '10-Movies'],
    ['/tv', '11-TV-Shows'],
    ['/music', '12-Music'],
    ['/playlists', '13-Entertainment-Playlists'],
    ['/search', '14-Entertainment-Search'],
    ['/tags', '15-Tags'],
  ]) {
    await s.page.evaluate((r) => {
      location.hash = r;
    }, route);
    await shot(file);
    if (route === '/tv' || route === '/music') {
      const main = s.page.locator('main');
      const input = main.locator('input[type="text"],input[type="search"]').first();
      const title = route === '/tv' ? 'Cascade' : 'Acoustic';
      const other = route === '/tv' ? 'Acoustic' : 'Cascade';
      const visible = main.getByText(new RegExp(title, 'i')).first();
      await visible.waitFor();
      assert.doesNotMatch(await main.innerText(), new RegExp(other + '|Sample Movie', 'i'));
      await input.fill('unmatched-title-001');
      await visible.waitFor({ state: 'hidden' });
      await input.fill(title.toLowerCase());
      await visible.waitFor();
      await input.fill('');
      console.log('Correct grouping and filtering', route);
    }
  }

  // Verify no redesign selectors are rendered anywhere
  const redesignCount = await s.page.evaluate(
    () => document.querySelectorAll('.lf-header, .lf-rail, .lf-hero, .lf-shell').length
  );
  assert.equal(redesignCount, 0, 'Found discontinued redesign DOM elements!');

  // Verify cleaned display title appears (no raw codec/extension)
  await s.page.evaluate(() => {
    location.hash = '/movies';
  });
  await s.delay(600);
  const moviesText = await s.page.locator('main').innerText();
  assert(
    moviesText.includes('Sample Movie (2024)'),
    'Display title cleaning missing in Movies: ' + moviesText
  );
  assert(!moviesText.includes('Acoustic'), 'Music item leaked into Movies!');

  // Open original video player and verify playback + controls + keyboard shortcut
  const entItems = await s.api('getLibrary');
  const movie = entItems.find((v) => v.filePath.includes('Sample.Movie'));
  assert(movie, 'Missing sample movie');
  const movieCard = s.page.locator('[data-tour="video-card-first"]').first();
  await movieCard.hover();
  await s.delay(250);
  await movieCard.getByTitle('Play Video').click();
  await s.page.locator('video[data-localflix-player]').waitFor({ timeout: 10000 });
  await s.delay(1000);
  await shot('16-Original-Player');
  const playerOk = await s.page.evaluate(() => {
    const v = document.querySelector('video[data-localflix-player]');
    return Boolean(v && v.readyState >= 2 && v.videoWidth > 0);
  });
  assert(playerOk, 'Original player video did not decode');
  // Exit player back to home for responsive sweep
  await s.page.keyboard.press('Escape');
  await s.delay(400);

  // Responsive overflow sweep on Home across required resolutions
  await s.page.evaluate(() => {
    location.hash = '/home';
  });
  const widths = [
    [1024, 768],
    [1280, 720],
    [1280, 800],
    [1366, 768],
    [1440, 900],
    [1536, 864],
    [1600, 900],
    [1672, 941],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
  ];
  const overflows = [];
  for (const [w, h] of widths) {
    await s.page.setViewportSize({ width: w, height: h });
    await s.delay(150);
    const hasOverflow = await s.page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    if (hasOverflow) overflows.push(`${w}x${h}`);
  }
  assert.deepEqual(overflows, [], 'Horizontal overflow at: ' + overflows.join(', '));
  assert.deepEqual(external, [], 'Unexpected renderer web requests');
  assert.deepEqual(s.errors, [], 'Page errors: ' + s.errors.join('; '));

  // Verify Settings displays the current package.json version dynamically
  const expectedVersion = 'v' + require('../package.json').version;
  await s.page.setViewportSize({ width: 1600, height: 900 });
  await s.page.evaluate(() => {
    location.hash = '/settings';
  });
  await s.delay(500);
  const settingsText = await s.page.locator('main').innerText();
  assert(
    settingsText.includes(expectedVersion),
    `Settings telemetry did not display ${expectedVersion}`
  );

  console.log(
    JSON.stringify(
      {
        status: 'PASS',
        outDir,
        viewportsTested: widths.length,
        overflows,
        redesignElements: redesignCount,
        pageErrors: s.errors.length,
      },
      null,
      2
    )
  );
});
