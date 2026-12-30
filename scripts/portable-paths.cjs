'use strict';
const path = require('node:path');

// A linked node_modules can resolve outside the worktree. Prisma embeds both
// absolute and relative generator paths, including fallback asset locations.
function portableClient(source, roots) {
  for (const root of [...new Set(roots)].sort((a, b) => b.length - a.length)) {
    source = source
      .replaceAll(JSON.stringify(root).slice(1, -1), '.')
      .replaceAll(root.split(path.sep).join('/'), '.');
  }
  return source
    .replace(/"relativePath":\s*"[^"]+"/g, '"relativePath": "../../../prisma"')
    .replace(
      /"(?:(?:\.\.\/)+)[^"]*?node_modules\/\.prisma\/client(?=\/|")/g,
      '"node_modules/.prisma/client'
    );
}

function checkPaths(data, home = process.env.USERPROFILE) {
  if (!home) throw new Error('Cannot check the Windows profile directory');
  const paths = [home, home.replaceAll('\\', '/'), JSON.stringify(home).slice(1, -1)];
  const normalized = data.toString('latin1').toLowerCase();
  if (
    paths.some((s) => normalized.includes(s.toLowerCase())) ||
    /localflix-development-backups|[a-z]:[\\/]+users[\\/]+[^\\/"\s]+[\\/]+(?:appdata|onedrive|desktop)[\\/]/i.test(
      normalized
    )
  )
    throw new Error('Personal build path in package');
}
module.exports = { portableClient, checkPaths };
