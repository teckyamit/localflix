# LocalFlix Documentation Index & Knowledge Base Map

Welcome to the **LocalFlix Enterprise Documentation System**. This directory contains detailed technical guides, architecture specifications, API references, database schemas, and performance benchmarks for LocalFlix Version 1.0.

---

## Technical Guides Navigation Map

### Core Architecture & System Design
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Electron Main Process, Worker Threads Pool, ContextBridge IPC, & Data Flow Architecture.
- [FOLDER_STRUCTURE.md](./FOLDER_STRUCTURE.md) — Directory map (`src/main`, `src/renderer`, `src/shared`, `prisma`), module boundaries & ownership guidelines.
- [API.md](./API.md) — ContextBridge IPC API (`window.api`), Main Process IPC handlers & Service methods.

### Subsystems & Pipelines
- [SCANNER.md](./SCANNER.md) — Recursive stream scanner, file discovery stream, worker allocation, & DB queue flushes.
- [TASK_MANAGER.md](./TASK_MANAGER.md) — Floating task manager widget, scan dashboard drawer, stage states, & summary cards.
- [WORKERS.md](./WORKERS.md) — Node.js `worker_threads` pool, metadata extraction worker, thumbnail generator, & memory isolation.
- [DATABASE.md](./DATABASE.md) — Prisma SQLite schema, indexes, atomic transactions, batch operations, & vacuuming.

### Performance & Quality Assurance
- [PERFORMANCE.md](./PERFORMANCE.md) — Node event loop protection (<15ms lag), 4 msgs/sec IPC throttling, & React 60 FPS rendering.
- [DEBUGGING.md](./DEBUGGING.md) — Dev Diagnostic Panel (<kbd>Ctrl+Shift+D</kbd>), FPS sampler, Event Loop Lag monitoring, & log files.
- [TESTING.md](./TESTING.md) — Vitest unit testing, 10,000 video stress testing, & QA regression matrix.

### Product & Development Lifecycle
- [FEATURES.md](./FEATURES.md) — Complete feature catalog & matrix.
- [ROADMAP.md](./ROADMAP.md) — Product vision, completed milestones, current sprint, & future releases.
- [CHANGELOG.md](./CHANGELOG.md) — Semantic version history & detailed release notes (v1.0.0, v0.9.5, v0.9.0).
- [KNOWN_ISSUES.md](./KNOWN_ISSUES.md) — Tracked issues, severity matrix, workarounds, & resolution status.
- [BUILD_GUIDE.md](./BUILD_GUIDE.md) — Development setup, Vite bundling, electron-builder NSIS / Portable packaging.
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Coding conventions, commit formatting, & PR submission checklist.
- [FAQ.md](./FAQ.md) — Frequently asked developer & architectural questions.

---

## Architectural Principles

1. **Single Source of Truth**: Reusable components (`MediaCard.tsx`, `GlobalTaskManagerWidget.tsx`) and single Zustand store slices (`useMediaStore.ts`, `usePlayerStore.ts`).
2. **Worker Isolation**: Heavy filesystem probing (`ffprobe`) and image resizing (`sharp`) run in separate Node.js `worker_threads`.
3. **Event Loop Protection**: Main process yields control back to Chromium's native message pump every 10 items via `setImmediate()`.
4. **IPC Throttling**: Progress messages emitted over IPC at most 4 updates/sec (250ms interval).
