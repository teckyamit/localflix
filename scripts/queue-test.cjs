const assert = require('node:assert/strict');
const session = require('./qa-session.cjs');
const { api, delay, errors, launch, close } = session;
async function main() {
  const { videos } = await session.preparePlaylist();

  const { page } = session;
  await page.getByText('Study', { exact: true }).first().click();
  await page.waitForURL('**/index.html#/home');
  await page.locator('aside').waitFor();
  await page.evaluate(() => (location.hash = '/playlists'));
  await page.getByText('Study set', { exact: true }).first().click();
  await page.getByText('Start Learning', { exact: true }).first().waitFor();
  await page.locator('aside').getByText('Search', { exact: true }).first().click();
  await page.waitForFunction(() => document.title === 'LocalFlix - Search');
  const input = page.getByPlaceholder('Search courses, lessons, topics, instructors...');
  await page.getByText('(2 Results)', { exact: true }).waitFor();
  await input.pressSequentially('Lecture', { delay: 80 });
  await input.fill('अध्याय');
  await page.getByText('(1 Result)', { exact: true }).waitFor();
  await delay(400);
  assert.equal((await api('getSearchHistory')).length, 0);
  await input.press('Enter');
  await input.blur();
  assert.deepEqual(
    (await api('getSearchHistory')).map((item) => item.query),
    ['अध्याय']
  );
  await input.fill('');
  await page.getByText('Clear History', { exact: true }).click();
  await delay(300);
  assert.equal((await api('getSearchHistory')).length, 0);
  console.log('Search count, title, suggestions and clear history passed');
  await page.evaluate(() => (location.hash = '/playlists'));
  await page.getByText('Study set', { exact: true }).first().click();
  await page.getByText('Start Learning', { exact: true }).first().click();
  const check = async (index) => {
    await page.waitForFunction(
      (id) => {
        const v = document.querySelector('video');
        return v?.currentSrc.includes(id) && !v.paused && v.currentTime > 0;
      },
      videos[index].id,
      { timeout: 16000 }
    );
  };
  await check(0);
  await page.getByTitle('Next Video (Shift + →)').click();
  await check(1);
  await page.getByTitle('Previous Video (Shift + ←)').click();
  await check(0);
  console.log('Next and previous passed');
  await page.locator('video').evaluate((v) => {
    v.currentTime = v.duration - 0.4;
  });
  await check(1);
  assert.deepEqual(errors, []);
  console.log('Autoplay passed');
  await page.locator('video').evaluate((v) => {
    v.currentTime = 36;
  });
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return v.currentTime >= 36 && !v.seeking && v.readyState >= 3;
  });
  await close();
  await launch();
  const saved = await api('getProgress', videos[1].id);
  assert(saved.lastPosition >= 36 && saved.lastPosition < 45);
  console.log('Verified save on exit', saved.lastPosition);
}
session.run(main);
