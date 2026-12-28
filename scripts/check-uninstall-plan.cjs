// Standalone static regression. No registry access, real uninstall or file removal.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const afterPack = require('./after-pack.cjs');

async function check() {
  const cwd = process.cwd();
  const box = fs.mkdtempSync(path.join(os.tmpdir(), 'LocalFlix-plan-'));
  const appOutDir = path.join(box, 'Test app');
  fs.mkdirSync(path.join(box, 'build'));
  fs.mkdirSync(path.join(appOutDir, 'resources'), { recursive: true });
  const fixture = (name) => fs.writeFileSync(path.join(appOutDir, name), 'fixture', { flag: 'wx' });
  try {
    process.chdir(box);
    fixture('LocalFlix.exe');
    fixture('resources/app.asar');
    await afterPack({ appOutDir });
    assert.throws(() => afterPack.verifyRemovalPlan(appOutDir), /differs/);
    fixture('resources/elevate.exe');
    afterPack.verifyRemovalPlan(appOutDir);
    const plan = fs.readFileSync('build/installed-files.nsh', 'utf8').trim().split('\r\n');
    assert.deepEqual(plan, [
      'Delete "$INSTDIR\\LocalFlix.exe"',
      'Delete "$INSTDIR\\resources\\app.asar"',
      'Delete "$INSTDIR\\resources\\elevate.exe"',
      'RMDir "$INSTDIR\\resources"',
    ]);
    fixture('resources/unrelated.txt');
    assert.throws(() => afterPack.verifyRemovalPlan(appOutDir), /differs/);
    fixture('$unsafe.txt');
    await assert.rejects(afterPack({ appOutDir }), /Unexpected package entry/);
    assert.equal(fs.readFileSync('build/installed-files.nsh', 'utf8').trim(), plan.join('\r\n'));
    console.log('Uninstall plan checks passed. Synthetic fixture directory:', box);
  } finally {
    process.chdir(cwd);
  }
}

check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
