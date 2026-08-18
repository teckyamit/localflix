# Architecture Guide: LocalFlix Desktop System Design

This document details the software architecture, process boundaries, thread model, IPC protocol, and data flows of **LocalFlix**.

---

## 1. High-Level Process Architecture

LocalFlix follows Electron's multi-process model with offloaded worker threads:

```
+-----------------------------------------------------------------------------------+
|                                 MAIN PROCESS                                      |
|  (src/main/main.ts, server.ts, scan-pipeline-engine.ts, safe-removal.service.ts)  |
|                                                                                   |
|  - Manages BrowserWindow native window lifecycle & OS integrations                |
|  - Operates local HTTP streaming server (Express, range requests 206)            |
|  - Coordinates Database Queue (Prisma SQLite connection pool)                     |
|  - Runs EventLoopMonitor (setImmediate sampling every 500ms)                      |
|                                                                                   |
|    +-------------------------------------------------------------------------+    |
|    |                        WORKER THREADS POOL                              |    |
|    |  (src/main/workers/metadata.worker.ts, thumbnail.service.ts)            |    |
|    |                                                                         |    |
|    |  - 4 x Metadata Probing Workers (ffprobe async execution)               |    |
|    |  - 2 x Thumbnail Poster Workers (sharp image generation)                |    |
|    +-------------------------------------------------------------------------+    |
+----------------------------------------+------------------------------------------+
                                         |
                       ContextBridge IPC (window.api)
                    Throttled to 4 updates/sec (250ms)
                                         |
+----------------------------------------v------------------------------------------+
|                               RENDERER PROCESS                                    |
|  (src/renderer/src/App.tsx, Home.tsx, Player.tsx, GlobalTaskManagerWidget.tsx)    |
|                                                                                   |
|  - Chromium V8 Engine rendering React 18 UI components                            |
|  - State management powered by Zustand stores (useMediaStore, usePlayerStore)     |
|  - Virtualized grids & list rendering (VirtualGrid.tsx, MediaCard.tsx)            |
|  - Real-time Dev Diagnostics Overlay (Ctrl+Shift+D)                               |
+-----------------------------------------------------------------------------------+
```

---

## 2. Key Architecture Components

### A. Electron Main Process (`src/main/main.ts`)
- Configures `webPreferences` with `contextIsolation: true`, `sandbox: false`, and `nodeIntegration: false`.
- Registers IPC handle/on routes via `video.controller.ts`.
- Initializes local HTTP streaming server (`server.ts`).

### B. Worker Threads Pool (`src/main/workers/`)
- `MetadataWorkerPool`: Manages 4 dedicated `worker_threads` for non-blocking ffprobe metadata extraction.
- Offloads file parsing off the main process, eliminating UI thread lockup.

### C. Event Loop Protection Monitor (`src/main/services/pipeline/event-loop-monitor.ts`)
- Samples Node.js main thread event loop delay every 500ms using `setImmediate()`.
- Automatically activates **Performance Mode** if lag exceeds 100ms, scaling worker concurrency down from 4 to 2 workers and throttling IPC emissions to 500ms.

### D. ContextBridge IPC & UI Update Queue (`src/main/services/pipeline/ui-update-queue.ts`)
- Throttles IPC progress emissions to **250ms (4 msgs/sec)**.
- Merges multiple worker file completions into a single batch tick, preventing IPC buffer saturation.

---

## 3. Communication & Data Flow

```
Renderer UI                IPC Bridge             Scan Engine            Worker Pool           Database
    |                          |                      |                      |                    |
    |--- startScan(folder) --->|                      |                      |                    |
    |                          |--- startScan() ----->|                      |                    |
    |                          |                      |--- spawnWorker() --->|                    |
    |                          |                      |                      |--- ffprobe() ----->|
    |                          |                      |<-- metadataResult ---|                    |
    |                          |                      |--- queueDbPayload() --------------------->|
    |                          |<-- batchProgress ----|                                           |
    |<-- onProgress(stats) ----|  (Every 250ms)       |                                           |
```

---

## 4. Architectural Constraints & Guardrails

- **Zero Direct Renderer File Access**: Renderer never uses Node `fs` module directly; all operations pass through ContextBridge `window.api`.
- **Atomic Database Mutations**: All multi-step database deletions (e.g. `SafeRemovalService`) use `prisma.$transaction([])`.
- **Strict Component Memoization**: Shared UI components (`MediaCard.tsx`, `GlobalTaskManagerWidget.tsx`) are wrapped in `React.memo` to prevent global re-render cascades.
