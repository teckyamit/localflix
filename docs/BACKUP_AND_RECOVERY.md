# Backup and Recovery

## What to Back Up

All user state lives inside `%APPDATA%\LocalFlix\`:

- `database.db` (plus active SQLite sidecars `database.db-wal` and `database.db-shm`)
- `thumbnails/` (generated video artwork and negative-cache markers)
- `window-state.json` and Chromium local storage (theme, sidebar collapse preference, custom playlist covers)
- `player_data/` (saved notes and screenshots)

Original video and audio files remain in their source folders and are never altered by LocalFlix.

## Creating a Full Closed-App Backup

1. Exit LocalFlix completely (right-click the system tray icon → **Exit LocalFlix**).
2. Confirm no `LocalFlix.exe` process remains running in Task Manager.
3. Copy `%APPDATA%\LocalFlix` to a separate backup location (for example, `LocalFlix-Backup-YYYY-MM-DD`).

For a catalog-only snapshot while running, use **Settings → Advanced → Backup Database** (creates a verified SQLite snapshot via `VACUUM INTO`).

## Restoring a Backup

### Catalog Restore (In-App)
1. Open **Settings → Advanced → Restore Database**.
2. Select a verified `.db` backup file.
3. LocalFlix validates the staged copy, writes an automatic pre-restore backup under `%APPDATA%\LocalFlix\backups\`, and replaces table rows transactionally.

### Full Folder Restore
1. Exit LocalFlix completely (including the tray).
2. Rename `%APPDATA%\LocalFlix` to `%APPDATA%\LocalFlix-Previous` so nothing is lost.
3. Copy your verified backup folder back to `%APPDATA%\LocalFlix`.
4. Relaunch LocalFlix and confirm profiles, playlists, and progress.

## Rolling Back an Application Version

- Never open a schema v2 database with a pre-v2 release binary.
- Exit the newer build completely, uninstall or close it, return to the prior build, and restore your matching closed-app backup if reverting across schema versions.
