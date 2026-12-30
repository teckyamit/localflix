# Changelog

All notable changes to LocalFlix are documented in this file. The project follows Semantic Versioning.

## [Unreleased]

Changes planned for future releases are tracked in [docs/ROADMAP.md](docs/ROADMAP.md).

## 1.2.0 · Windows candidate · 2026-12-30

- Retained both profiles, compact sidebar, Quick Playlists, folder synchronization, learning order and course review.
- Fixed repeated playback initialization and stale playlist replay decisions. Serialized explicit playback restarts.
- Isolated development sessions from the installed library and narrowed playback subscriptions.
- Updated Electron to 45.8.3. Added checks for private paths, native binary mismatches and accidental runtime files.
- Distribution is on hold. See [release notes](RELEASE-NOTES.md) and the [production audit](docs/release/LOCALFLIX-PRODUCTION-AUDIT.md).

## [1.2.0-RC1] — 2026-12-28 (Release Candidate)

Unsigned Windows x64 release candidate for isolated acceptance testing. No public GitHub Release or stable `v1.2.0` tag has been published yet.

### Added
- **Smart TV Series, Season & Episode Management**: Virtual grouping of TV episodes into series and season views with Series/Episodes toggle, numeric ordering, and season transitions.
- **Automatic Study Folder Playlists**: Newly registered Study folders automatically create linked, naturally ordered playlists supporting nested units, manual reordering, persistent exclusions, auto-sync toggles, deletion suppression, and explicit recreation.
- **Global Collapsible Sidebar**: Top-left hamburger toggle switching between `260 px` expanded and `72 px` icon-only widths across Entertainment and Study with persistent preference, tooltips, keyboard (`Enter`/`Space`/`Escape`) toggling, and temporary narrow-window auto-collapse (`<= 960 px`).
- **Quick Playlists Floating Panel**: Compact collapsed-rail button (`LibraryBig`) opening a portaled panel beside the sidebar (`left: 80px`, `300 px` wide, max `72%` viewport height) with conditional Unicode search (`> 5` playlists), active highlight, context-menu actions, empty state, and profile-specific footer.
- **Crash Recovery**: Top-level React `ErrorBoundary` offering safe local recovery (**Try Again**, **Return Home**, **Reload App**) without exposing stack traces.
- **Shared Formatting**: Centralized `formatByteSize()` and `formatPlural()` helpers in `src/shared/format.ts`.
- **RC1 Preview & Documentation Suite**: `Preview-LocalFlix-1.2.0-RC1.bat`, user/architecture/testing/database/troubleshooting guides, and sanitized documentation screenshots.

### Changed
- Unified application version metadata to `1.2.0` across `package.json`, `package-lock.json`, `src/shared/version.ts`, and `FeatureCenter.tsx`.
- Versioned Windows packaging artifacts (`LocalFlix-Setup-1.2.0-x64.exe`, `LocalFlix-Portable-1.2.0-x64.exe`).
- Configured packaged Windows builds with `autoHideMenuBar: true` and an `Edit`/`Window`-only application menu (removing default DevTools/Reload entries from `Alt`).
- Added `sandbox: true` on the splash screen window and off-screen display clamping plus `isMaximized` restoration for saved window bounds.
- Updated `scripts/preview-*.cjs` in the published source tree to read `LOCALFLIX_BASELINE_DB` from the environment instead of embedding machine-specific directories.

### Fixed
- **Folder Scan Progress Isolation**: Scoped active scan state to matching profile and folder IDs so unrelated folders retain saved counts, sizes, and statuses.
- **Thumbnail Cache Reuse & Frame Selection**: Added reduced-decode validation against nonempty corrupt images, zero re-extraction on unchanged rescans, live playlist population during background artwork work, and multi-offset logo/blank frame rejection.
- **Floating Help & Task Widget Clearance**: Fixed collapsed Help button dimensions (`50 × 50 px`), vertical stacking gap (`14 px`), and scroll clearance beneath the floating stack.
- **Up Next Sequencing & Progress Sync**: Centralized episode queue resolution, eliminated unrelated-series leakage, and committed outgoing playback positions synchronously on seek/switch/exit.
- **Audio Compatibility**: Added FFprobe-driven detection and on-demand FFmpeg audio-only transcode/remux for `AC3`, `E-AC3`, `DTS`, and legacy containers with multi-audio track switching.
- **Search History**: Removed `onBlur` recording in `Search.tsx` so mid-typing fragments are no longer saved; only explicit `Enter` submissions persist.
- **Sidebar Keyboard Handling**: Scoped `Home.tsx`'s global `keydown` handler so it no longer swallows `Enter`/`Space` on focused buttons or the sidebar toggle.
- **Formatting & Restore Hygiene**: Replaced `0.00 GB` small-file readouts with accurate `B`/`KB`/`MB`/`GB` units, fixed singular/plural labels, and cleaned up failed temporary restore staging files.

### Performance
- Reduced compatibility stream first-byte latency (`-frag_duration 500000 -flush_packets 1`), compacted FFprobe JSON output, added bounded persistent probe caching (`300` entries), and coordinated thumbnail concurrency during active playback/compat streaming.
- Bounded renderer artwork LRU caches and halved Sharp cache footprint (`16 MB`).

### Security
- Enforced strict offline Content-Security-Policy in `src/renderer/index.html` and removed external Google Fonts links.
- Scoped `media:open-location` and `video:update-media-type` strictly to the active profile with allowed `mediaType` enum validation.
- Removed the unused loopback `GET /api/media` endpoint.
- Verified `0` private databases, personal media, credentials, or build outputs tracked in Git.

### Known Limitations
- Unsigned Windows binaries (`NotSigned`).
- Native NSIS install/upgrade/uninstall lifecycle pending validation in an isolated VM/Sandbox.
- Physical Windows monitor scaling (`125%`–`200%`) and multi-monitor moves pending verification.
- Continuous 30–60 minute endurance playback soak pending.
- Development/build-time `npm audit` advisories (including `prisma` CLI, excluded from `app.asar`).
- Portable executable shares `%APPDATA%\LocalFlix` unless launched with `--user-data-dir=<path>`.
- Automatic update checking is not implemented.

## [1.1.1] — 2026-12-27

- Restored the original LocalFlix UI selectively from stabilization checkpoint `e3f42c0` while retaining verified backend, classification, thumbnail, compatibility playback, and performance improvements.

## [1.0.0] — 2026-07-22

- Stabilized initial production desktop build, Windows NSIS/portable packaging, multi-threaded scanning, local HTTP `206` streaming, dual-profile foundations, and SQLite persistence.
