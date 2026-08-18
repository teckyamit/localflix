# Semantic Changelog & Release Notes History

All notable changes to **LocalFlix** are documented in this file. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [1.0.0] - 2026-07-22

### Added
- Enterprise Desktop Performance Engine (`event-loop-monitor.ts`) with Node.js event loop delay sampling (<15ms lag guarantee).
- Persistent floating Task Manager widget & Scan Dashboard drawer modal.
- Safe Library Removal pipeline (`safe-removal.service.ts`) with atomic DB deletions & 30s Undo banner.
- In-App Feature Center (`/features`) displaying What's New, Release Notes, Roadmap, & System Health.
- Developer Diagnostic Panel (`<Ctrl+Shift+D>`) with real-time FPS sampler and event loop lag metrics.

### Changed
- Throttled IPC progress emissions to **250ms (4 updates/sec)**.
- Throttled renderer background catalog re-fetching to **at most once every 5 seconds**.
- Wrapped `MediaCard.tsx`, `GlobalTaskManagerWidget.tsx`, `ScanDashboardModal.tsx`, `LibraryRemovalModal.tsx`, and `DevDiagnosticPanel.tsx` in `React.memo`.

### Fixed
- Fixed UI freezes during 500+ file indexing.
- Fixed widget flickering and repeated re-opening after scan completion.
- Fixed database write lock collisions during concurrent scan operations.
- Fixed unclosed JSX tag Babel compilation error in `ScanDashboardModal.tsx`.

---

## [0.9.5] - 2026-07-15

### Added
- Steam UI style background indexing floating widget.
- Real-time video throughput calculation (`items/min`) and remaining ETA countdown.

---

## [0.9.0] - 2026-07-01

### Added
- Initial Electron 34 runtime with local Express HTTP 206 video streaming server.
- Prisma SQLite database schema setup with Adult, Kids, and Education profile modes.
