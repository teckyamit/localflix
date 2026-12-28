# LocalFlix {{VERSION}} for Windows x64

**{{SIGNING}}** production release candidate. Isolated preview only — no automatic installation or publication.

## What's New in 1.2.0

- **Smart TV Series, Season & Episode Management**: Virtual grouping of Entertainment TV episodes into series and season views with chronological numeric ordering, season transitions, and consistent Up Next sequencing.
- **Automatic Study Folder Playlists**: Newly registered Study folders automatically link to editable, naturally ordered playlists supporting manual reordering, individual exclusions, auto-sync toggle, and persistent deletion suppression.
- **Folder-Scoped Scan Progress & Validated Thumbnail Cache**: Per-folder progress isolation, reduced-decode validation against nonempty corrupt images, zero unnecessary re-extraction on unchanged rescans, and live playlist population during background artwork work.
- **Global Collapsible Sidebar & Quick Playlists**: Top-left hamburger toggle switching between `260 px` expanded and `72 px` icon-only widths across Entertainment and Study with persistent preference, keyboard (`Enter`/`Space`/`Escape`) support, narrow-window auto-collapse, tooltips, and a portaled Quick Playlists floating panel with conditional Unicode search (`> 5` playlists), active highlight, and full context-menu integration.
- **Security, Offline-First & Stability Hardening**:
  - Removed external Google Fonts links in favor of bundled offline Inter/Outfit fonts and enforced a strict offline Content-Security-Policy.
  - Scoped `media:open-location` and `video:update-media-type` strictly to the active profile with media-type enum validation.
  - Removed the unused loopback `/api/media` route.
  - Added a top-level React `ErrorBoundary` for graceful recovery from unexpected interface errors.
  - Removed default Electron DevTools/Reload menu items in packaged builds while keeping `Edit` copy/paste shortcuts and hiding the menu bar visually.
  - Added off-screen display clamping and maximized-state restoration for window bounds.
  - Stopped `Search` page blur events from saving incomplete mid-typing fragments into search history.
  - Standardized byte-size (`B`/`KB`/`MB`/`GB`) and singular/plural formatting across Library, Home, Playlists, Tags, and FeatureCenter.
  - Added failed-restore staging cleanup while preserving original databases and verified backups.
- **Retained Core Capabilities**: Dual-profile isolation (`Study` and `Entertainment`), Music inside Entertainment, FFmpeg compatibility audio/container playback with track switching, fractional playback resume, exit-time save flush, and intentional folder removal rules (no auto-restoration of removed registrations).

## Release Notes & Verification Scope

See `INSTALLATION_GUIDE.md`, `USER_GUIDE.md`, `BACKUP_AND_RECOVERY.md`, and `KNOWN_ISSUES.md` included alongside this package. Keep a closed-app backup of `%APPDATA%\LocalFlix` before installing or upgrading over any existing setup.
