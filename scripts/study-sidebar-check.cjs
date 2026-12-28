const s = require('./qa-session.cjs'),
  path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
s.run(async () => {
  fs.mkdirSync(s.user);
  fs.mkdirSync(s.media);
  const db = new DatabaseSync(path.join(s.user, 'database.db'));
  db.exec(fs.readFileSync('prisma/runtime.sql', 'utf8') + '; PRAGMA user_version=2;');
  db.exec(`INSERT INTO Profile(id,name,avatar,isDefault,updatedAt) VALUES('a','Study','📚',1,CURRENT_TIMESTAMP),('b','Entertainment','🎬',0,CURRENT_TIMESTAMP);
 INSERT INTO Settings(activeProfileId,defaultProfileId,onboardingCompleted,preferences,updatedAt) VALUES('a','a',1,'{"dontShowQuickStart":true,"closeAction":"exit"}',CURRENT_TIMESTAMP);`);
  const folder = db.prepare(
    'INSERT INTO Folder(id,profileId,name,path,watcherEnabled,updatedAt) VALUES(?,?,?,?,0,CURRENT_TIMESTAMP)'
  );
  const item = db.prepare(
    'INSERT INTO Video(id,profileId,title,filePath,folderId,codec,resolution,duration,size) VALUES(?,?,?,?,?,?,?,?,?)'
  );
  const sizes = [10, 50, 111, 250, 500, 1000];
  const label = (n) =>
    n === 1000
      ? 'Unit 1000 — Long Study playlist name for testing sidebar truncation and numbers — C++ Programming (Advanced)'
      : 'Course ' + n;
  db.exec('BEGIN');
  for (const size of sizes) {
    const root = path.join(s.media, label(size));
    fs.mkdirSync(root);
    folder.run(String(size), 'a', label(size), root);
    for (let i = 1; i <= size; i++)
      item.run(
        size + '-' + i,
        'a',
        'Lecture ' + i,
        path.join(root, 'Lecture ' + i + '.mp4'),
        String(size),
        'h264',
        '720p',
        90,
        5000
      );
  }
  db.exec('COMMIT');
  db.close();
  await s.launch();
  const p = s.page;
  await p.getByText('Study', { exact: true }).first().click();
  await p.locator('aside').waitFor();
  await p.evaluate(() => (location.hash = '/library'));
  await p.getByText('Create Playlist', { exact: true }).first().waitFor({ timeout: 30000 });
  await s.delay(1100);
  for (const size of sizes) {
    const card = p.getByTitle(label(size), { exact: true }).first().locator('../../../..');
    const button = card.getByText('Create Playlist', { exact: true });
    await button.scrollIntoViewIfNeeded();
    const initial = await p.evaluate(() => {
      window.beats = [];
      window.ticker = setInterval(() => window.beats.push(performance.now()), 16);
      return performance.now();
    });
    await button.evaluate((b) => b.click());
    const name = p.locator('aside').getByText(label(size), { exact: true });
    await name.waitFor({ timeout: 30000 });
    const metrics = await p.evaluate(async (start) => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      clearInterval(window.ticker);
      const end = performance.now(),
        beats = [start, ...window.beats, end];
      return [
        Math.round(end - start),
        Math.round(Math.max(...beats.slice(1).map((n, i) => n - beats[i]))),
      ];
    }, initial);
    const info = await name.evaluate((el) => ({
      text: el.parentElement.innerText,
      overflow: getComputedStyle(el).textOverflow,
      width: el.clientWidth,
      scroll: el.scrollWidth,
    }));
    assert(info.text.includes(String(size)));
    if (size === 1000) {
      assert.equal(info.overflow, 'ellipsis');
      await name.scrollIntoViewIfNeeded();
      await p.screenshot({ path: path.join(s.root, 'sidebar.png') });
    }
    console.log('sidebar ms, longest timer gap ms', size, ...metrics, info.width, info.scroll);
  }
  assert.deepEqual(s.errors, []);
});
