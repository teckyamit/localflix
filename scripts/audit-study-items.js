const { openSandbox } = require('../prisma/sandbox.cjs');

const db = openSandbox();
try {
  const types = db
    .prepare(
      'SELECT v.mediaType, COUNT(*) AS n FROM Video v JOIN Profile p ON p.id = v.profileId ' +
        'WHERE p.name = ? GROUP BY v.mediaType'
    )
    .all('Study');
  console.info(
    'Study videos',
    types.reduce((sum, row) => sum + row.n, 0)
  );
  console.table(types);
} finally {
  db.close();
}
