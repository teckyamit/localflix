# Testing & Verification Guide

All automated tests and QA scripts run against isolated temporary directories and synthetic fixtures — never against personal databases or media libraries.

## Automated Unit & Integration Suite

```powershell
npm run typecheck    # TypeScript checks for main & renderer
npm run lint         # ESLint (--max-warnings 0)
npm test             # Vitest suite (32 files, 252 tests)
npm run build:fast   # Prisma generate + typecheck + Vite production build
```

Test coverage includes:
- Database isolation, schema migration, backup/restore, and corrupt-file rejection (`database-isolation.test.ts`, `storage.test.ts`, `production-hardening.test.ts`).
- Study folder playlists, natural ordering, exclusions, deletion suppression, and scan progress isolation (`study-playlists.test.ts`, `scan-progress.test.ts`).
- Entertainment TV series grouping, episode sequencing, spinoffs, and pack ranges (`tv-series-catalog.test.ts`, `episode-sequencing.test.ts`, `catalog.test.ts`).
- Thumbnail validation, frame scoring, audio compatibility, and performance bounds (`thumbnail.test.ts`, `audio-compatibility.test.ts`, `audio-performance.test.ts`, `media-compatibility.test.ts`).
- Global collapsible sidebar and Quick Playlists helpers (`sidebar.test.ts`, `quick-playlists.test.ts`).
- Window bounds sanitization, media-type validation, and formatting helpers (`production-hardening.test.ts`).

## Packaged Windows Verification

Build and verify the Windows package:

```powershell
$env:LOCALFLIX_RELEASE_DIR = 'release/LocalFlix-1.2.0-RC1'
npm run build:win
npm run release:verify
```

Run isolated packaged QA suites (add `$env:LOCALFLIX_QA_HIDE = '1'` to run windows hidden):

```powershell
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:LOCALFLIX_RELEASE_DIR = 'release/LocalFlix-1.2.0-RC1'
node scripts/packaged.cjs
node scripts/queue-test.cjs
node scripts/profile-check.cjs
node scripts/original-ui-check.cjs
node scripts/compat-check.cjs
node scripts/scan-controls-check.cjs
node scripts/portable-test.cjs
```

## Isolated RC1 Manual Preview

Run `Preview-LocalFlix-1.2.0-RC1.bat` from the repository root after building `release/LocalFlix-1.2.0-RC1/`:
- **Option 1**: Clean empty isolated library.
- **Option 2**: Disposable verified copy of the SQLite path specified in `LOCALFLIX_BASELINE_DB`.
- **Option 3**: Resume the most recent isolated RC1 preview session under `%TEMP%\LocalFlix-RC1-Preview-*\`.

## Current Verification Boundaries

The following remain **NOT TESTED** in automated runs:
- Clean NSIS install/upgrade/uninstall execution on the main Windows OS (recommended in a Sandbox/VM first).
- Physical Windows monitor scaling (`125%`–`200%`) and multi-monitor moves (Chromium-emulated scales passed).
- Continuous 30–60 minute endurance playback soak.
- Authenticode code signing (`NotSigned`).
