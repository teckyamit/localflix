<p align="center">
  <img src="assets/logos/logo.png" alt="LocalFlix Logo" width="88" />
</p>

<h1 align="center">LocalFlix</h1>

<p align="center">
  An offline-first desktop media library for entertainment and structured learning.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.2.0--candidate-e50914" alt="Version 1.2.0" />
  <img src="https://img.shields.io/badge/Electron-45.8.3-47848F" alt="Electron 45.8.3" />
  <img src="https://img.shields.io/badge/React-18.3.1-61DAFB" alt="React 18.3.1" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-3178C6" alt="TypeScript 5.9.3" />
  <img src="https://img.shields.io/badge/SQLite-Prisma%206-2D3748" alt="SQLite Prisma 6" />
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D6" alt="Windows x64" />
  <img src="https://img.shields.io/badge/tests-378%20passing-10B981" alt="378 passing tests" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License" />
</p>

> **Status:** `1.2.0` is a **release candidate** for isolated personal acceptance testing on Windows x64. Installers are currently unsigned and no public GitHub Release has been published yet.

## Current Windows candidate

LocalFlix 1.2.0 is an **unsigned release candidate for internal testing**. Distribution remains on hold. Read the [release notes](RELEASE-NOTES.md), [installation guide](INSTALLATION.md), [limitations](KNOWN-LIMITATIONS.md) and [production audit](docs/release/LOCALFLIX-PRODUCTION-AUDIT.md). Use the candidate guides for this build.

The Windows x64 package uses Electron 45.8.3. Build with Node 22.14 or later and the locked npm dependencies. Run `npm test`, `npm run lint` and `npm run typecheck` before `npm run build:win`. Use an unused output directory via `LOCALFLIX_RELEASE_DIR`. Validate it with `npm run release:verify`. The desktop application does not require these development tools.

The real-library launcher is for local development. Run `node scripts/build-real-library.cjs` first. Open `Preview-LocalFlix-Real-Library.bat` and press Enter to use a protected copy. Option 2 backs up and refreshes the copy when the preview is closed. Option 3 resumes it. Option 4 is a separate generated-media environment. Never commit local sessions or evidence.

## Overview

**LocalFlix** organizes, catalogs, and plays locally stored video and audio collections directly from disk without requiring cloud accounts, remote streaming servers, or an internet connection.

Every user library is separated into two independent profiles:

- **Entertainment** — Movies, TV series with automatic season and episode grouping, music, playlists, favorites, watch history, and Continue Watching.
- **Study** — Course folders, automatically synchronized lecture playlists, natural numeric ordering, Learning Paths, Learning Hub, bookmarks, notes, and study progress.

All metadata, watch history, playlists, thumbnails, and preferences are stored locally in `%APPDATA%\LocalFlix`. Original media files are never modified, moved, renamed, or deleted.

## Key Features

### Entertainment
- Movies, TV Shows, and Music sections with category isolation (songs stay out of movie and TV shelves).
- Automatic virtual **TV Series**, **Season**, and **Episode** grouping with toggleable **Series** and **Episodes** views.
- Chronological numeric episode ordering across multi-season libraries, multi-episode packs, and spinoffs.
- Same-series **Up Next** panel with automatic season transitions and accurate resume progress.
- Continue Watching, Favorites, Tags, Statistics, and custom playlists.

### Study
- **Course Library** with per-folder scanning progress, file counts, sizes, and watcher toggles.
- Automatic folder-linked playlists for newly registered Study folders, ordered naturally across nested units and chapters.
- Editable playlists supporting manual **Custom Order**, individual lesson exclusions, descriptions, **Auto-sync with Source Folder**, and **Reset to Automatic Order**.
- Persistent deletion suppression so deleting a linked playlist never causes automatic recreation until explicitly requested via **Create Playlist**.
- Learning Paths, Learning Hub, resume tracking, bookmarks, notes, Focus Mode, and Audio Mode.

### Media Playback
- Native HTML5 playback over a loopback HTTP `206 Partial Content` streaming server for instant range seeking.
- On-demand bundled **FFmpeg** compatibility streaming (`remux` / audio-only `transcode`) for legacy containers (`AVI`, `FLV`, `WMV`, `MPG`, `MPEG`, `TS`) and Dolby audio (`AC3`, `E-AC3`, `DTS`).
- Multi-audio track switching, subtitle support, playback speed controls, Cinema Mode, Audio Mode, A–B loop, Mini Player, and keyboard shortcuts.
- Immediate outgoing progress persistence when seeking, switching items, closing the player, or exiting the app.

### Library Management & Interface
- Incremental recursive scanning with folder-scoped progress cards, pause/resume/cancel, and Chokidar file watching.
- Validated two-worker **FFmpeg** / **Sharp** thumbnail caching with multi-offset frame sampling and persistent negative cache.
- Persistent **global collapsible sidebar** (`260 px` expanded / `72 px` icon-only) with right-side tooltips, keyboard (`Enter`/`Space`/`Escape`) toggling, and narrow-window auto-collapse.
- Portaled **Quick Playlists** floating panel in collapsed mode with conditional Unicode search (`> 5` playlists), active highlight, and full context-menu management.
- Strict offline Content-Security-Policy, bundled Inter/Outfit fonts, top-level React `ErrorBoundary`, and clean Windows menu bar.

### Privacy & Performance
- Zero outbound telemetry, analytics, or remote font requests.
- Profile-scoped IPC authorization with active-workspace validation on media, playlist, folder, tag, and history handlers.
- Bounded LRU artwork cache, persistent compact FFprobe cache, playback-aware thumbnail throttling, and clean shutdown of child processes and watchers.

## Screenshots

All screenshots below use synthetic demonstration fixtures captured in isolated application data.

![Profile Selection](docs/images/profile-selection.png)

| Entertainment Home | Study Home |
| --- | --- |
| ![Entertainment Home](docs/images/entertainment-home.png) | ![Study Home](docs/images/study-home.png) |

| TV Shows Series Grouping | Study Folder Playlists |
| --- | --- |
| ![TV Shows](docs/images/tv-shows.png) | ![Study Playlists](docs/images/study-playlists.png) |

| Movies Library | Video Player |
| --- | --- |
| ![Movies](docs/images/movies.png) | ![Video Player](docs/images/video-player.png) |

| Settings & Version Status |
| --- |
| ![Settings](docs/images/settings.png) |

## Technology Stack

| Layer | Technology | Version | Purpose |
| --- | --- | --- | --- |
| Desktop Runtime | Electron | `45.8.3` | Windows desktop shell, tray, sandboxing, IPC |
| UI Framework | React + TypeScript | `18.3.1` / `5.9.3` | Strictly typed modular renderer |
| State | Zustand | `4.5.7` | Profile, media, player, sidebar, and UI stores |
| Styling | Tailwind CSS | `3.4.19` | Token-based dark/light/OLED/midnight themes |
| Routing | React Router DOM | `7.18.8` | Hash-based desktop navigation |
| Database | SQLite + Prisma ORM | `6.19.3` | Local relational catalog and schema migrations |
| Streaming Server | Express | `4.22.3` | Loopback HTTP `206` range & compat streaming |
| Media Tools | `ffmpeg-static` / `ffprobe-static` | Bundled | Probing, thumbnails, and compat audio/remux |
| Imaging | Sharp | `0.35.6` | Frame analysis and thumbnail encoding |
| Watcher | Chokidar | `3.6.0` | Incremental local directory watching |
| Build & Packaging | Vite + Electron Builder | `5.4.21` / `24.13.3` | Bundling, NSIS installer, portable EXE |
| Testing | Vitest + Playwright Core | `2.1.9` / `1.55.1` | Unit, SQLite, and packaged Electron QA |

## System Requirements

- **Operating System (tested):** Windows 10 or Windows 11 (64-bit x64). macOS and Linux targets are not currently validated.
- The Windows package includes the runtime and media tools. Test clean-machine operation before distribution.
- **Development hardware verified:** Intel Core i3-10110U (`2C/4T`) with `8 GB` RAM (`~452 MB` steady 4-process idle working set).
- **Development tooling:** Node.js `>= 22.14.0`, npm, and Git.

## Installation & Building

No public GitHub Release binaries are currently published for `1.2.0`. Build from source on Windows x64:

```powershell
git clone --branch fix/compact-sidebar-motion https://github.com/teckyamit/LocalFlix.git
cd LocalFlix
npm ci
npm run prisma:generate
npm run build:win
npm run release:verify
```

The build writes:
- `release/LocalFlix-Setup-1.2.0-x64.exe` (NSIS installer, current-user)
- `release/LocalFlix-Portable-1.2.0-x64.exe` (self-extracting portable executable)
- `release/win-unpacked/LocalFlix.exe` (unpacked desktop application)

> **Code Signing:** Packaged Windows binaries are currently **unsigned** (`NotSigned`). Windows Defender SmartScreen may display an "Unknown publisher" prompt. See the [candidate installation guide](INSTALLATION.md) and keep Windows protections enabled.

## Development Setup

```powershell
# Install dependencies (clean lockfile install)
npm ci

# Generate Prisma Client
npm run prisma:generate

# Run development server + Electron window
npm run dev

# Verification commands
npm run typecheck
npm run lint
npm test
npm run build:fast
```

No personal database or media library is required to develop or run automated tests. Development sessions store isolated data in `%APPDATA%\LocalFlix-Development\`.

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/TESTING.md](docs/TESTING.md) for details.

## Project Structure

```text
LocalFlix/
├── assets/                   # Branding logos
├── build/                    # Icons and NSIS installer hooks
├── docs/                     # User, architecture, database, and developer guides
│   └── images/               # Public-safe synthetic UI screenshots
├── prisma/                   # Prisma schema, runtime DDL, and migrations
├── scripts/                  # Build, verification, cleanup, and QA scripts
├── src/
│   ├── main/                 # Electron main process, IPC, DB, streaming, services
│   │   ├── controllers/      # IPC controllers
│   │   ├── repositories/     # Prisma data access layer
│   │   ├── services/         # Scanning, thumbnails, Study sync, compat streaming
│   │   └── workers/          # Background metadata worker
│   ├── shared/               # Cross-process types, formatting, classifiers, compatibility
│   └── renderer/             # React 18 UI, stores, hooks, pages, and components
└── tests/                    # Vitest unit and SQLite integration suite (32 files)
```

## Data Storage & Privacy

- All data stays locally in `%APPDATA%\LocalFlix` (`database.db`, `thumbnails/`, `window-state.json`, `player_data/`).
- No media files, paths, viewing habits, or search terms leave the machine.
- The renderer runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and an offline-only Content-Security-Policy.
- See [docs/DATABASE.md](docs/DATABASE.md) and [docs/BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md).

## Backup & Recovery

1. Exit LocalFlix completely (including the system tray).
2. Copy `%APPDATA%\LocalFlix` to a separate backup location.
3. Alternatively, use **Settings → Advanced → Backup Database** for a verified SQLite snapshot.

Restore instructions and schema migration protections are documented in [docs/BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md).

## Known Limitations

- Windows installers and portable executables are **unsigned** (`NotSigned`).
- Native NSIS install/upgrade/uninstall lifecycle testing on a clean VM/Sandbox is pending.
- Physical Windows monitor scaling (`125%`–`200%`) and multi-monitor moves have not been tested (Chromium-emulated scales passed).
- A 60-minute low-rate playback run passed. An earlier run ended unexpectedly. High-resolution endurance testing remains open.
- `npm audit` reports dev/build-time advisories (including `prisma` CLI, excluded from packaged `app.asar`).
- Portable mode shares `%APPDATA%\LocalFlix` unless launched with `--user-data-dir=<path>`.
- Automatic remote update checking is not implemented (offline placeholder toggle exists in Settings).
- Playback codec coverage depends on Chromium decoding and bundled FFmpeg compatibility fallback; see [docs/PLAYBACK_COMPATIBILITY.md](docs/PLAYBACK_COMPATIBILITY.md).

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for completed milestones and planned future improvements.

## Documentation

Full documentation index: [docs/README.md](docs/README.md)

- [Architecture](docs/ARCHITECTURE.md)
- [Changelog](CHANGELOG.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Installation Guide](docs/INSTALLATION.md)
- [User Guide](docs/USER_GUIDE.md)
- [Study Profile](docs/STUDY_PROFILE.md)
- [Entertainment Profile](docs/ENTERTAINMENT_PROFILE.md)
- [Playback Compatibility](docs/PLAYBACK_COMPATIBILITY.md)
- [Database & Migrations](docs/DATABASE.md)
- [Backup & Recovery](docs/BACKUP_AND_RECOVERY.md)
- [Testing Guide](docs/TESTING.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)

## Contributing & Security

- Contributions: [CONTRIBUTING.md](CONTRIBUTING.md)
- Security reporting: [SECURITY.md](SECURITY.md)
- Issues & feedback: [GitHub Issues](https://github.com/teckyamit/LocalFlix/issues)

## License

The project license is [MIT](LICENSE). Third-party media tools and libraries have separate terms. Distribution remains on hold pending review.
