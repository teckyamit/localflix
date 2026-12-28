// Generated, silent local media only. Never point this at a user database.
const fs = require('node:fs'),
  p = require('node:path'),
  cp = require('node:child_process'),
  sharp = require('sharp'),
  { DatabaseSync } = require('node:sqlite');
function art(i, lesson) {
  const a = [
      '#3594ff',
      '#9665df',
      '#04bed4',
      '#f09036',
      '#f54564',
      '#16a790',
      '#3148aa',
      '#ffb75f',
    ][i % 8],
    b = ['#041344', '#271039', '#032952', '#4c2136', '#270e44', '#09264a', '#032339', '#662031'][
      i % 8
    ];
  const seq = (n, fn) => Array.from({ length: n }, (_, k) => fn(k)).join('');
  const dots = seq(
    170,
    (j) =>
      `<circle cx="${(j * 271 + i * 7) % 960}" cy="${(j * 3571) % 320}" r="${(j % 3) / 2 + 0.3}" fill="white" opacity=".6"/>`
  );
  const ranges = seq(
    8,
    (j) =>
      `<path d="M-10 540 ${seq(99, (k) => `L${k * 10} ${220 + j * 40 + Math.sin(k / 13 + i + 2 * j) * 70 + Math.cos(k / 6 + j) * 23 + 9 * Math.cos(k * 151 + j)} `)}V540Z" fill="${b}" opacity="${0.22 + j * 0.09}"/>`
  );
  const orbit = seq(
    8,
    (j) =>
      `<ellipse rx="${220 - 12 * j}" ry="85" transform="translate(610 255) rotate(${i * 27 + j * 22})" stroke="white" fill="none" opacity=".52" stroke-width="3"/>`
  );
  const sky = `<circle cx="${600 + ((i * 37) % 190)}" cy="205" r="${74 + (i % 4) * 18}" fill="#fff5dc"/>${ranges}`;
  const slide = `<text x="65" y="80" font-size="22" letter-spacing="4" fill="#7beaff">DESIGN FOUNDATIONS</text><text x="65" y="158" font-size="48" font-weight="bold" fill="white">Light and colour</text><path d="M65 190H152" stroke="${a}" stroke-width="6"/>${seq(5, (j) => `<circle cx="${220 + 125 * j}" cy="320" r="84" fill="${['#7728ed', '#3479ec', '#12cbca', '#f6d45d', '#ff655b'][j]}" opacity=".86"/>`)}<text x="65" y="463" font-size="22" fill="white">01    /    The visible spectrum</text>`;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" font-family="Arial"><defs><linearGradient id="g" x2="0.2" y2="1"><stop stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><rect width="960" height="540" fill="url(#g)"/>${lesson ? '<rect width="960" height="540" fill="#041538" opacity=".83"/>' + slide : dots + (i < 12 ? orbit : sky)}</svg>`
  );
}
module.exports = async function seed(s) {
  const { user, media, ffmpeg, root } = s;
  if (fs.existsSync(user) || !p.basename(root).startsWith('LocalFlix-QA-'))
    throw Error('Fresh QA storage required');
  const thumbs = p.join(user, 'thumbnails');
  fs.mkdirSync(thumbs, { recursive: true });
  fs.mkdirSync(media);
  const db = new DatabaseSync(p.join(user, 'database.db'));
  db.exec(fs.readFileSync('prisma/runtime.sql', 'utf8') + ';PRAGMA user_version=1;');
  db.exec(`INSERT INTO Profile(id,name,avatar,isDefault,updatedAt) VALUES('a','Study','📚',1,CURRENT_TIMESTAMP),('b','Entertainment','🎬',0,CURRENT_TIMESTAMP);
 INSERT INTO Settings(activeProfileId,defaultProfileId,onboardingCompleted,preferences,updatedAt) VALUES('a','a',1,'{"dontShowQuickStart":true,"closeAction":"exit"}',CURRENT_TIMESTAMP);`);
  const image = p.join(root, 'frame.png'),
    clip = p.join(root, 'clip.mp4');
  await sharp(art(0, true)).png().toFile(image);
  const make = (input, out) =>
    cp.execFileSync(
      ffmpeg,
      [
        '-loglevel',
        'error',
        '-loop',
        '1',
        '-framerate',
        '3',
        '-i',
        input,
        '-t',
        '150',
        '-c:v',
        'libx264',
        '-threads',
        '2',
        '-pix_fmt',
        'yuv420p',
        '-an',
        out,
      ],
      { windowsHide: true }
    );
  make(image, clip);
  const movies = [
    'Afterglow',
    'Helios',
    'Tidal Echo',
    'Alpine',
    'The Atlas',
    'Sundown',
    'Moon River',
    'Odyssey',
    'First Light',
    'Arcadia',
    'Ember Sky',
    'Islands',
    'Perihelion',
    'Quiet Waters',
    'The Crossing',
    'Skylines',
    'Seasons',
    'Cascade S01E01',
    'Cascade S01E02',
    'Cascade S02E01',
  ];
  let index = 0;
  for (const [f, folder] of [
    'Design Foundations',
    'Graph Theory',
    'Digital Systems',
    'Data Structures',
    'Cinema',
  ].entries()) {
    const dir = p.join(media, folder),
      id = f === 4 ? 'b' : 'a';
    fs.mkdirSync(dir);
    db.prepare(
      'INSERT INTO Folder(id,profileId,path,name,updatedAt,watcherEnabled) VALUES(?,?,?,?,CURRENT_TIMESTAMP,0)'
    ).run('f' + f, id, dir, folder);
    for (let n = 0; n < (f === 4 ? movies.length : 10); n++) {
      const v = 'v' + index++,
        name =
          f === 4
            ? movies[n]
            : 'Lecture ' +
              (n + 1) +
              ' - ' +
              [
                'Composition',
                'Balance',
                'Light and colour',
                'Perspective',
                'Visual rhythm',
                'Typography',
                'Scale',
                'Sketching',
                'Pattern',
                'Conclusion',
              ][n];
      const file = p.join(dir, name + '.mp4'),
        thumb = p.join(thumbs, v + '.jpg');
      const artIndex = f === 4 ? n + 12 : f === 0 && n > 0 ? n : f;
      const cached = p.join(root, 'ill' + artIndex + '.jpg');
      if (!fs.existsSync(cached)) await sharp(art(artIndex)).jpeg().toFile(cached);
      fs.copyFileSync(cached, thumb);
      if (f === 4) {
        const poster = Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><path fill="none" stroke="white" stroke-width="2" opacity=".65" d="M25 25H375V575H25Z"/><text x="200" y="535" font-family="Arial" font-size="17" fill="white" text-anchor="middle" letter-spacing="6">LOCALFLIX</text></svg>'
        );
        await sharp(thumb)
          .resize(400, 600, { position: 'right' })
          .composite([{ input: poster }])
          .jpeg()
          .toFile(p.join(dir, name + '-poster.jpg'));
      }
      if (f === 4 && [0, 17].includes(n)) make(thumb, file);
      else fs.copyFileSync(clip, file);
      db.prepare(
        'INSERT INTO Video(id,profileId,title,filePath,folder,folderId,duration,thumbnail,resolution,codec,mediaType,genre,year,createdAt) VALUES(?,?,?,?,?,?,150,?,?,?,?,?,?,?)'
      ).run(
        v,
        id,
        name,
        file,
        folder,
        'f' + f,
        thumb,
        '540p',
        'h264',
        f === 4 ? (n >= 17 ? 'TV_SHOW' : 'MOVIE') : 'COURSE',
        f === 4 ? 'Adventure, Drama' : null,
        2025,
        Date.now() - (100 * f + n) * 60000
      );
      if ((f !== 4 && n <= [2, 4, 5, 3][f]) || (f === 4 && n > 0 && n <= 6)) {
        let done = f !== 4 && (n !== 2 || f !== 0);
        db.prepare(
          'INSERT INTO WatchHistory(id,profileId,videoId,lastPosition,duration,completed,lastWatched) VALUES(?,?,?,?,150,?,?)'
        ).run('h' + v, id, v, done ? 150 : 30 + n * 12, +done, Date.now() - n * 10000);
      }
    }
  }
  db.close();
};
