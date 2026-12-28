const { openSandbox } = require('./sandbox.cjs');

const db = openSandbox({ seed: true });
try {
  db.prepare(
    'INSERT INTO Settings(id, updatedAt) VALUES (?, CURRENT_TIMESTAMP) ON CONFLICT(id) DO NOTHING'
  ).run('global_settings');
  console.info('LocalFlix sandbox settings initialized. Existing records retained.');
} finally {
  db.close();
}
