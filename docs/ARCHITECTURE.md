# LocalFlix Architecture

This document reflects the actual `1.2.0-RC1` implementation.

## High-Level Application Architecture

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (Sandboxed React 18)"]
    UI["Pages & Components\n(Home, TV Shows, Library, Playlists, Player)"]
    Stores["Zustand Stores\n(useProfileStore, useMediaStore,\nusePlayerStore, useSidebarStore)"]
    UI --> Stores
  end

  Preload["Preload Bridge\n(contextBridge window.api)"]

  subgraph Main["Electron Main Process"]
    IPC["IPC Router & Ownership Guard\n(src/main/ipc.ts)"]
    Server["Loopback HTTP 206 Server\n(127.0.0.1 + UUID prefix)"]
    DB["Prisma ORM + SQLite\n(database.db, WAL mode)"]
    Scan["ScanPipelineEngine\n& Chokidar WatcherService"]
    Thumb["ThumbnailService\n(2 workers, Sharp validation)"]
    Compat["CompatStreamService\n(FFprobe + FFmpeg fMP4)"]
  end

  Stores <--> Preload
  Preload <--> IPC
  IPC --> DB
  IPC --> Scan
  IPC --> Thumb
  UI -- "HTTP range / compat" --> Server
  Server --> DB
  Server --> Compat
  Scan --> DB
  Scan --> Thumb
```

## Key Subsystems

- **Main process (`src/main/`)**: Lifecycle, single-instance lock, production menu bar, window-state clamping (`window-state.ts`), custom `media://` artwork protocol (realpath + allowlist validation), system tray, shutdown progress flush (`flushPlayback`), and safe process cleanup (`stopMediaTools`).
- **Preload (`src/main/preload.ts`)**: Exposes a curated `window.api` contract via `contextBridge` with `contextIsolation: true`, `nodeIntegration: false`, and `sandbox: true`.
- **IPC (`src/main/ipc.ts`)**: Verifies sender window/mainFrame, serializes progress writes, and enforces active-profile ownership for playlists, folders, tags, videos, and bulk selections.
- **Database (`src/main/db.ts`, `src/main/storage.ts`)**: Uses SQLite (WAL mode) through Prisma Client with schema version `2`, pre-migration backups, `PRAGMA integrity_check` / `foreign_key_check`, and safe table-only restore.
- **Shared layer (`src/shared/`)**: Cross-process contracts, `formatByteSize`/`formatPlural`, `MediaClassifier`, `displayTitle`, `lecture-order`, `media-compatibility`, `scan-progress`, `catalog`, and `version`.
- **Renderer (`src/renderer/src/`)**: Original LocalFlix UI wrapped in `ErrorBoundary`, React Router `HashRouter`, Zustand stores, offline Inter/Outfit `@fontsource-variable` fonts, strict offline CSP, persistent collapsible `Sidebar`, and portaled `QuickPlaylistsPanel`.

## Folder Registration & Media Scanning Workflow

```mermaid
flowchart TD
  Add["User adds or rescans folder"] --> Queue["ScanPipelineEngine\n(serialized per-session lock)"]
  Queue --> Discover["Recursive discovery\n(Chokidar watcher + fs scan)"]
  Discover --> Batch["Commit batched Video records\n(SQLite via Prisma)"]
  Batch --> StudySync["Study playlist reconciliation\n(if profile is Study & linked)"]
  Batch --> Thumbs["ThumbnailService\n(reduced-decode cache check\n-> FFmpeg/Sharp only on misses/corrupt)"]
  Thumbs --> Events["Monotonic sequence IPC events\n(profileId + folderId + sessionId)"]
  Events --> UI["Library card + Task Widget\n(isolated per-folder status)"]
```

## Automatic Study Playlist Synchronization Workflow

```mermaid
flowchart TD
  Reg["Register new Study folder"] --> Pending["Create StudySource (pending=true)"]
  Pending --> Create["Create linked Playlist in separate transaction"]
  Create --> Reconcile["Reconcile committed Video IDs\n(natural unit/chapter/number order)"]
  Reconcile --> Rules{"Check StudyOverride\n& manualOrder flag"}
  Rules -- "Excluded" --> Skip["Keep lesson excluded"]
  Rules -- "Manual order" --> Append["Keep existing order,\nappend new arrivals naturally"]
  Rules -- "Auto order" --> Sort["Sort with src/shared/lecture-order.ts"]
  Del["User deletes linked playlist"] --> Suppress["Clear overrides, set unlinked\nnon-pending marker (no auto-recreate)"]
  Suppress --> Manual["User clicks Create Playlist\n(explicit recreation)"]
```

## TV Series & Episode Detection Workflow

```mermaid
flowchart TD
  Items["Entertainment TV_SHOW records"] --> Parse["upNextResolver.ts\nparseTVShowEpisode()"]
  Parse --> Clean["Normalize separators & strip\nleading sequence prefixes\n(preserve numeric titles & spinoffs)"]
  Clean --> Group["tvSeriesCatalog.ts\nGroup by seriesKey -> season"]
  Group --> Sort["Sort numerically:\nseason -> episode -> part -> tie-break\n(Season 0 specials separated)"]
  Sort --> Views["Series View / Season Selector /\nEpisodes View / Same-Series Up Next"]
```

## Native & Compatibility Playback Workflow

```mermaid
flowchart TD
  Open["User opens media item"] --> Probe["Cached FFprobe inspection\n(GET /probe/:id)"]
  Probe --> Plan["decidePlaybackPlan()\n(src/shared/media-compatibility.ts)"]
  Plan -- "Supported video + audio" --> Direct["Direct HTTP 206 stream\n(zero FFmpeg overhead)"]
  Plan -- "HEVC/H.264 + AC3/E-AC3/DTS" --> AudioOnly["FFmpeg remux + audio transcode\n(fragmented MP4, AAC stereo)"]
  Plan -- "Legacy container / Hi10P" --> Transcode["FFmpeg video+audio transcode\n(fragmented MP4)"]
  Direct --> Player["Player.tsx HTMLVideoElement\n+ commitProgress()"]
  AudioOnly --> Player
  Transcode --> Player
```
