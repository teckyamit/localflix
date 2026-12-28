# Contributing to LocalFlix

Thank you for your interest in contributing to LocalFlix.

## Development Environment

- Windows 10 or Windows 11 (x64)
- Node.js `>= 22.14.0`
- npm (bundled with Node.js)
- Git

## Setup

```powershell
git clone https://github.com/teckyamit/LocalFlix.git
cd LocalFlix
npm ci
npm run prisma:generate
npm run dev
```

Development builds store isolated data under `%APPDATA%\LocalFlix-Development\` and never touch `%APPDATA%\LocalFlix\`.

## Branching & Commit Style

- Branch from `main` using descriptive names (`feat/<topic>`, `fix/<topic>`, `docs/<topic>`).
- Use Conventional Commit messages:
  - `feat(scope): add behavior`
  - `fix(scope): resolve defect`
  - `perf(scope): measurable performance improvement`
  - `docs: update documentation`
  - `test: expand automated coverage`
  - `chore: maintenance and tooling`

## Engineering Guidelines

1. **Single Source of Truth**: Update shared components (`MediaCard`, `Sidebar`, `QuickPlaylistsPanel`), stores (`useMediaStore`, `usePlayerStore`, `useSidebarStore`), and helpers (`src/shared/`) instead of duplicating logic across pages.
2. **Offline-First & Privacy**: Do not add external analytics, telemetry, remote font CDNs, or outbound network requirements.
3. **Profile Isolation**: All queries, mutations, watchers, search results, and IPC handlers must respect active profile ownership.
4. **Main-Process Responsiveness**: Keep `ffprobe`, `ffmpeg`, `sharp`, and large filesystem traversals asynchronous with bounded concurrency.
5. **TypeScript & Lint Discipline**: Keep `npm run typecheck` at zero errors and `npm run lint` (`--max-warnings 0`) at zero warnings.

## Testing & Verification Before Opening a PR

```powershell
npm run typecheck
npm run lint
npm test
npm run build:fast
```

For packaging or player changes, also verify Windows packaging and relevant isolated QA scripts:

```powershell
npm run build:win
npm run release:verify
```

## Database & Personal Data Safety

- Never commit `.db`, `.sqlite`, `.db-wal`, `.db-shm`, backups, thumbnails, logs, media files, installers, credentials, or personal screenshots.
- Use disposable temporary directories and synthetic media fixtures for testing.
- Any Prisma schema change must include safe runtime migration logic in `prisma/runtime.sql` and preserve existing user records with verified backups.

## Pull Request Checklist

- Clear description of the problem, solution, and affected areas.
- Automated tests added or updated for behavioral changes.
- TypeScript, ESLint, Vitest, and `build:fast` passing.
- Documentation updated when user-facing behavior changes.
- No unrelated changes, personal paths, or generated build outputs included.
