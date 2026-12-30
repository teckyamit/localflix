const fs = require('node:fs');
const path = require('node:path');
const notices = [
  'LocalFlix | Third-party notices',
  'FFmpeg 6.1.1 essentials (Gyan) and FFprobe 4.0.2 are GPL version 3 enabled builds.',
  'https://ffmpeg.org/ and https://ffmpeg.org/legal.html',
  'Redistribution hold. Verify matching corresponding source and build scripts before external distribution.',
  'The installer also includes the Electron and Chromium license files in the application directory.',
  'Electron ' + require('electron/package.json').version,
  fs.readFileSync('node_modules/electron/dist/LICENSE', 'utf8'),
];
for (const file of [
  'LICENSE',
  'node_modules/ffmpeg-static/ffmpeg.exe.LICENSE',
  'node_modules/ffmpeg-static/ffmpeg.exe.README',
])
  notices.push(fs.readFileSync(file, 'utf8'));
for (const [dir, entry] of Object.entries(require('../package-lock.json').packages)) {
  if (
    !dir ||
    !fs.existsSync(dir) ||
    (entry.dev &&
      !/fontsource-variable|react(-dom|-router)?$|react-router-dom|lucide-react|zustand|scheduler|ffprobe-static|ffmpeg-static/.test(
        dir
      ))
  )
    continue;
  if (/@img\/sharp-/.test(dir) && !dir.endsWith('win32-x64')) continue;
  const license = fs.readdirSync(dir).find((f) => /^licen[cs]e(\.(txt|md))?$/i.test(f));
  notices.push(
    dir.split('node_modules/').pop() +
      ' ' +
      entry.version +
      ' | ' +
      (entry.license || 'See upstream terms')
  );
  if (license) notices.push(fs.readFileSync(path.join(dir, license), 'utf8'));
}
fs.writeFileSync('build/THIRD_PARTY_NOTICES.txt', notices.join('\n\n'));

const target = 'build/generated-prisma';
fs.mkdirSync(target, { recursive: true });
for (const name of ['default.js', 'index.js', 'schema.prisma', 'package.json']) {
  const source = fs.readFileSync('node_modules/.prisma/client/' + name, 'utf8');
  const {portableClient, checkPaths} = require('./portable-paths.cjs');
  const sanitized = portableClient(source, [process.cwd(), path.dirname(fs.realpathSync.native('node_modules'))]);
  checkPaths(sanitized);
  fs.writeFileSync(path.join(target, name), sanitized);
}
