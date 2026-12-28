const s = require('./qa-session.cjs'),
  fs = require('fs'),
  path = require('path'),
  { DatabaseSync } = require('node:sqlite');
s.run(async () => {
  fs.mkdirSync(s.user);
  await s.launch();
  let profile = await s.api('getActiveProfile');
  await s.api('updateSettings', {
    dontShowQuickStart: true,
    closeAction: 'exit',
    onboardingCompleted: true,
  });
  await s.close();
  let n = 0;
  for (let count of [764, 1000, 5000, 10000]) {
    const db = new DatabaseSync(path.join(s.user, 'database.db'));
    db.exec('begin');
    const q = db.prepare(
      'insert into Video(id,profileId,title,filePath,thumbnail,duration) values(?,?,?,?,?,300)'
    );
    for (; n < count; n++)
      q.run(
        'v' + n,
        profile.id,
        'Lecture ' + n,
        'C:\\Synthetic\\Course ' + Math.floor(n / 60) + '\\Lecture ' + n + '.mp4',
        'fixture'
      );
    db.exec('commit');
    db.close();
    const t = Date.now();
    await s.launch();
    let start = Date.now();
    const size = await s.page.evaluate(async () => (await window.api.getLibrary()).length);
    let end = Date.now();
    if (size !== count) throw Error('Unexpected catalog size');
    console.log(
      JSON.stringify({
        size,
        startup: start - t,
        ipc: end - start,
        MB: Math.round((await s.mem()).reduce((a, b) => a + b.kb, 0) / 1024),
      })
    );
    await s.close();
  }
});
