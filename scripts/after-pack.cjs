const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const manifest = 'build/installed-files.nsh';

// Only exact paths below INSTDIR. No recursion, globs, variable expansion or reparse points.
function removalPlan(appOutDir, beforeNsis) {
  const files = new Set();
  const dirs = [];
  function collect(relative = '') {
    const entries = fs.readdirSync(path.join(appOutDir, relative), { withFileTypes: true });
    for (const item of entries.sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (/[$"\r\n*?\\/]/.test(item.name) || item.isSymbolicLink())
        throw new Error('Unexpected package entry');
      const child = path.join(relative, item.name);
      const name = child.split(path.sep).join('\\');
      if (item.isDirectory()) {
        collect(child);
        dirs.push('RMDir "$INSTDIR\\' + name + '"');
      } else if (item.isFile()) {
        files.add(name);
      } else throw new Error('Unexpected file type in package');
    }
  }
  collect();
  // Builder 24 copies this helper after the afterPack hook, before NSIS archives the app.
  if (beforeNsis) files.add('resources\\elevate.exe');
  const deletes = [...files].sort().map(name => 'Delete "$INSTDIR\\' + name + '"');
  return [...deletes, ...dirs, ''].join('\r\n');
}

module.exports = async ({ appOutDir }) => {
  fs.writeFileSync(manifest, removalPlan(appOutDir, true));
};

module.exports.verifyRemovalPlan = (appOutDir) => {
  assert.equal(
    fs.readFileSync(manifest, 'utf8'),
    removalPlan(appOutDir, false),
    'NSIS removal list differs from the finished package. Review added or missing files.'
  );
};
