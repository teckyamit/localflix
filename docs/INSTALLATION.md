# Installation Guide (Windows x64)

## Prerequisites

- Windows 10 or Windows 11 (64-bit x64).
- No separate installation of Node.js, npm, Git, Python, FFmpeg, FFprobe, or SQLite is required — all runtime dependencies and offline fonts are bundled.

## Code Signing Notice

`LocalFlix 1.2.0-RC1` builds are **unsigned** (`NotSigned`). Windows Defender SmartScreen may display an "Unknown publisher" warning on first launch. Verify SHA-256 checksums against `SHA256SUMS.txt` when using built artifacts.

## Installing From Source Build

1. Build locally using `npm run build:win` (see [DEVELOPMENT.md](DEVELOPMENT.md)).
2. Close any running LocalFlix instance completely (right-click tray icon → **Exit LocalFlix**).
3. Back up `%APPDATA%\LocalFlix` to a safe separate folder before upgrading (see [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md)).
4. Double-click `LocalFlix-Setup-1.2.0-x64.exe` and choose **Current User**.
5. Pick the default location or an empty dedicated folder (never a media folder).
6. Complete setup and launch from the Start Menu or Desktop shortcut.

## Portable Executable

- Double-click `LocalFlix-Portable-1.2.0-x64.exe` and wait for extraction.
- **Important:** Portable mode shares `%APPDATA%\LocalFlix` with any installed copy on the same Windows account unless launched with `--user-data-dir=<path>`.
- Moving only the portable `.exe` does not move your database, thumbnails, or preferences.

## Uninstalling Safely

1. Exit LocalFlix fully (including the tray).
2. Open **Windows Settings → Apps → Installed apps → LocalFlix → Uninstall**.
3. The uninstaller deletes only packaged application files listed in the generated manifest. `%APPDATA%\LocalFlix` and all original media folders are preserved.
