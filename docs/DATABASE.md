# Database & Storage

LocalFlix persists its catalog in a local SQLite database accessed through **Prisma ORM** (`prisma/schema.prisma`, `prisma/runtime.sql`) in **WAL mode**.

## Storage Locations

| Mode | Directory | Database File |
| --- | --- | --- |
| Packaged Windows app (installed & portable) | `%APPDATA%\LocalFlix\` | `database.db` |
| Development (`npm run dev`) | `%APPDATA%\LocalFlix-Development\` | `development.db` |
| Isolated preview / QA | `--user-data-dir=<temp path>` | `<temp path>\database.db` |

## Core Tables (Schema Version `2`)

- **`Profile`**: Independent workspaces (`study` or `entertainment`).
- **`Folder`**: Registered scan roots with saved file counts, sizes, last scan timestamps, watcher flags, and status.
- **`Video`**: Indexed local media records scoped by `profileId` and `folderId`, including classification (`mediaType`, `isManualType`), duration, resolution, codec, and cached thumbnail path.
- **`Playlist` & `PlaylistVideo`**: Ordered playlists owned by a profile.
- **`StudySource` & `StudyOverride`**: Links a registered Study folder to its optional automatic playlist (`pending`, `autoSync`, `manualOrder`) and tracks per-lesson manual inclusions/exclusions.
- **`Favorite`, `WatchHistory`, `Tag`, `VideoTag`, `SearchHistory`, `Settings`**: Profile-scoped user state and global app settings.

## Safe Initialization & Migrations (`src/main/storage.ts`)

1. `PRAGMA busy_timeout=5000`, `PRAGMA foreign_keys=ON`, and `PRAGMA trusted_schema=OFF` are enforced on startup.
2. If `PRAGMA user_version` is newer than the app supports (`> 2`), startup aborts cleanly rather than downgrading.
3. Before migrating an existing database, `backupBeforeChange()` writes a verified snapshot via `VACUUM INTO` inside `backups/`.
4. Schema upgrades run inside `BEGIN IMMEDIATE` / `COMMIT` with rollback on failure, followed by `PRAGMA integrity_check` and `PRAGMA foreign_key_check`.
5. Corrupted or non-SQLite database files fail safely without overwriting the original file.

## Safe Restore

- `restoreStorage()` snapshots the selected backup to a temporary stage file, validates mandatory tables (`Video`, `Settings`), upgrades if needed, creates an automatic pre-restore backup of the current database, and copies only known application tables inside a single transaction.
- Failed staging validation removes only the failed temporary stage copy and leaves your original database and backups untouched.
