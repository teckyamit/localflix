const { openSandbox } = require('../prisma/sandbox.cjs');

const db = openSandbox();
try {
  for (const table of ['Profile', 'Settings', 'Folder', 'Video', 'Playlist', 'PlaylistVideo']) {
    console.log(table, db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n);
  }
  console.table(
    db
      .prepare(
        'SELECT p.name, COUNT(v.videoId) AS videoCount FROM Playlist p ' +
          'LEFT JOIN PlaylistVideo v ON p.id = v.playlistId GROUP BY p.id'
      )
      .all()
  );
} finally {
  db.close();
}
