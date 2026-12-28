# Troubleshooting

## App Does Not Open or Shows a Startup Error
- Verify no old `LocalFlix.exe` process is lingering in Task Manager (check the system tray as well).
- Ensure `%APPDATA%\LocalFlix` has write permissions and sufficient free disk space.
- If a database error appears, **do not delete `database.db`**. Back up `%APPDATA%\LocalFlix` first and follow [BACKUP_AND_RECOVERY.md](BACKUP_AND_RECOVERY.md).

## Windows SmartScreen Warns About Unknown Publisher
- `1.2.0-RC1` binaries are unsigned (`NotSigned`). Confirm you built the executable yourself or verified its SHA-256 checksum against `SHA256SUMS.txt` before proceeding.

## Video Plays Without Audio
- LocalFlix automatically probes and switches unsupported audio codecs (`AC3`, `E-AC3`, `DTS`) to FFmpeg audio-only compatibility streaming.
- Open the player's **Audio** menu to verify the selected track. If the file genuinely has no audio stream, the player displays `"This video has no audio track."`

## Missing Videos or Empty Search Results
- Confirm you are in the correct workspace (**Entertainment** vs. **Study**).
- Check **My Library** / **Course Library** to verify the folder is registered and accessible (disconnected external drives keep catalog entries safely without deleting them).

## Thumbnails Not Updating After Replacing a File
- Valid unchanged thumbnails are reused automatically. To force regeneration for changed artwork, run **Rebuild Thumbnails** from the scan controls or rescan the folder.

## Deleted Study Playlist Did Not Come Back on Rescan
- This is intentional. Deleting a linked Study playlist suppresses automatic recreation while keeping your videos and progress intact. Click **Create Playlist** on that folder card in **Course Library** to recreate it explicitly.

## Sidebar Collapsed Automatically on a Small Window
- Windows narrower than or equal to `960 px` temporarily collapse the sidebar to keep content readable without overwriting your persisted preference. Widen the window to restore the expanded sidebar.

## Portable Build Shows the Same Library as Installed Copy
- By default, portable mode uses `%APPDATA%\LocalFlix`. To run completely isolated, launch with `--user-data-dir=<path>` or use `Preview-LocalFlix-1.2.0-RC1.bat`.
