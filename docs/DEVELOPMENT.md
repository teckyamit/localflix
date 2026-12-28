# Development Guide

## Prerequisites

- Windows 10 or 11 (x64)
- Node.js `>= 22.14.0`
- npm (included with Node.js)
- Git

## First-Time Setup

```powershell
git clone https://github.com/teckyamit/LocalFlix.git
cd LocalFlix
npm ci
npm run prisma:generate
```

LocalFlix requires no `.env` secrets to run offline. In non-packaged development mode, `src/main/db.ts` automatically isolates SQLite, thumbnails, and Chromium storage inside `%APPDATA%\LocalFlix-Development\`.

## Common Scripts (`package.json`)

| Script | Description |
| --- | --- |
| `npm run dev` | Start Vite dev server (port `5175`) with Electron |
| `npm run prisma:generate` | Regenerate Prisma Client |
| `npm run typecheck` | Type-check main and renderer TypeScript projects |
| `npm run lint` | Run ESLint with `--max-warnings 0` |
| `npm test` | Run Vitest unit & SQLite integration suite |
| `npm run build:fast` | Prisma generate + typecheck + Vite production build |
| `npm run build:win` | Full Windows x64 build (unpacked, NSIS, portable) |
| `npm run build:unpacked` | Build unpacked directory only |
| `npm run build:installer` | Build NSIS installer only |
| `npm run build:portable` | Build portable executable only |
| `npm run release:verify` | Verify packaged binaries, ASAR contents, checksums, and metadata |
| `npm run test:packaged` | Run isolated packaged end-to-end check |
| `npm run clean:preview` | Preview cleanable generated artifacts |
| `npm run clean:safe` | Remove safe disposable staging outputs |

## Packaging Output Target

By default `scripts/windows.cjs` writes artifacts to `release/`. Override the destination without touching existing releases:

```powershell
$env:LOCALFLIX_RELEASE_DIR = 'release/LocalFlix-1.2.0-RC1'
npm run build:win
npm run release:verify
```

## Isolated Preview Launchers

Preview scripts support optional isolated baseline testing without touching personal AppData:

- Set `LOCALFLIX_BASELINE_DB` to a closed read-only SQLite copy when using `--mode=library`, or run `--mode=clean` for an empty temporary library.
- Always exit preview instances completely (including the system tray) before replacing an unpacked build directory.
