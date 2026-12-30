# Removing LocalFlix 1.2.0

**Private Windows test environments only.** The removal procedure has not been verified on a clean installation.

1. Exit LocalFlix including the tray. Close the portable application as well.
2. Back up the catalog using the application backup feature. Keep a separate copy of the complete closed per-user LocalFlix data folder, including notes and any SQLite sidecars. Store backups outside the installation directory.
3. For an installed copy use Windows Settings → Apps → Installed apps → LocalFlix → Uninstall. For the portable edition remove only the downloaded application file after quitting.
4. Verify that the original videos, subtitles, notes and catalog backup are intact. Do not erase the per-user folder to resolve a version problem.

The installer is configured to keep application data. Older builds might not understand an upgraded database. Restore a verified pre-upgrade copy in a separate, compatible test environment before considering a rollback.
