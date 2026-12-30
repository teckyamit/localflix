'use strict';
// Only fresh temporary QA directories. Exercise abrupt exit after a completed write.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { _electron } = require('playwright-core');
const { DatabaseSync } = require('node:sqlite');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-Reopen-'));
const user = path.join(base, 'Private profile');
const executablePath = path.resolve(require('./release-path.cjs'), 'win-unpacked/LocalFlix.exe');
const args = ['--user-data-dir=' + user];
let app;
async function launch() {
  const start = Date.now();
  app = await _electron.launch({ executablePath, cwd: base, args, timeout: 60000 });
  assert.equal(await app.evaluate(({ app }) => app.getPath('userData')), user);
  let page;
  for (let i = 0; i < 250 && !page; i++) {
    page = app.windows().find((w) => w.url().startsWith('file:'));
    if (!page) await new Promise((r) => setTimeout(r, 120));
  }
  assert(page);
  const win = await app.browserWindow(page);
  await win.evaluate((w) => {
    w.webContents.setBackgroundThrottling(false);
    w.hide();
  });
  await page.getByText('Study', { exact: true }).first().waitFor({ timeout: 30000 });
  assert.equal(await page.evaluate(() => window.api.ping()), 'pong');
  console.log('Ready', Date.now() - start);
  return page;
}
async function run() {
  const p = await launch();
  await p.evaluate(() =>
    window.api.updateSettings({
      volume: 0.321,
      dontShowQuickStart: true,
      onboardingCompleted: true,
      closeAction: 'exit',
    })
  );
  assert.equal(await p.evaluate(async () => (await window.api.getSettings()).volume), 0.321);
  const secondary = spawn(executablePath, args, { cwd: base, windowsHide: true, stdio: 'ignore' });
  const [code] = await once(secondary, 'exit', { signal: AbortSignal.timeout(30000) });
  assert.equal(code, 0);
  assert.equal(await p.evaluate(() => window.api.ping()), 'pong');
  console.log('Second process exited with healthy primary');
  const exited = once(app.process(), 'exit', { signal: AbortSignal.timeout(30000) });
  await app.evaluate(({ app }) => {
    setTimeout(() => app.exit(0), 100);
  });
  await exited;
  app = null;
  const file = path.join(user, 'database.db');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  } finally {
    db.close();
  }
  for (let n = 0; n < 3; n++) {
    const page = await launch();
    assert.equal(await page.evaluate(async () => (await window.api.getSettings()).volume), 0.321);
    await app.close();
    app = null;
  }
  console.log('Abrupt exit after commit and three immediate restarts passed');
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (app) await app.close().catch(() => {});
  });
