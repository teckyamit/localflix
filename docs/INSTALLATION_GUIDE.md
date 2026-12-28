# Installing LocalFlix {{VERSION}}

This Windows x64 build is **{{SIGNING}}**. Verify its SHA-256 checksum against `SHA256SUMS.txt` and keep Windows Defender/SmartScreen protections enabled. Windows may display an "Unknown publisher" prompt for unsigned builds.

## Prerequisites

- Windows 10 or Windows 11 (64-bit x64).
- No separate installation of Node.js, npm, Git, Python, FFmpeg, FFprobe, or a database server is required — all runtime binaries and offline fonts are bundled inside the package.

## Upgrading From an Earlier Version

1. Close LocalFlix completely (including **Exit LocalFlix** in the system tray).
2. Back up `%APPDATA%\LocalFlix` to a safe separate location while LocalFlix is closed (see `BACKUP_AND_RECOVERY.md`).
3. Keep all original media files untouched in their existing folders.

## Installing (NSIS Installer)

1. Double-click **LocalFlix-Setup-{{VERSION}}-x64.exe**.
2. Choose **Current User** and accept the default installation folder (or pick an empty dedicated LocalFlix folder — never select a folder containing media or other programs).
3. Complete the wizard and launch from **Finish**, the **Start Menu**, or the **Desktop** shortcut.
4. Confirm your profiles, playlists, watch history, and saved positions appear correctly.

## Using Portable Mode

- Double-click **LocalFlix-Portable-{{VERSION}}-x64.exe** and allow a few seconds for self-extraction.
- **Data storage note**: Both the installed and portable editions store data under the current Windows account's `%APPDATA%\LocalFlix` folder unless explicitly launched with `--user-data-dir=<path>`. Running the portable executable without `--user-data-dir` shares the same library database as an installed copy.
- Moving the portable `.exe` alone does not move your database, thumbnails, or preferences.

## Uninstalling Safely

1. Exit LocalFlix fully (including the system tray).
2. Open **Windows Settings → Apps → Installed apps → LocalFlix → Uninstall**.
3. The uninstaller removes only the files packaged in this release (`build/installed-files.nsh`). It preserves `%APPDATA%\LocalFlix` (database, watch history, playlists, thumbnails, preferences) and never touches your media folders.
