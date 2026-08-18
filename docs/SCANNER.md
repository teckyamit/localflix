# Scanner Architecture & Background Indexing Guide

This document details the non-blocking background scanning pipeline, recursive file discovery stream, worker allocation, and performance optimizations used in **LocalFlix**.

---

## 1. Pipeline Overview

The scanning system indexes directories containing thousands of video files without blocking the Electron main thread or freezing the React user interface.

```
+-----------------------------------------------------------------------------------+
|                            SCAN PIPELINE LIFECYCLE                                |
|                                                                                   |
|  1. DISCOVERING: AsyncStreamScanner streams folder items asynchronously           |
|                                 |                                                 |
|                                 v                                                 |
|  2. EXTRACTING METADATA: 4 x Worker Threads execute ffprobe concurrently          |
|                                 |                                                 |
|                                 v                                                 |
|  3. GENERATING THUMBNAILS: 2 x Workers generate poster images via sharp           |
|                                 |                                                 |
|                                 v                                                 |
|  4. UPDATING DATABASE: DatabaseQueue flushes batch flushes (50 items / 200ms)    |
|                                 |                                                 |
|                                 v                                                 |
|  5. FINALIZING & COMPLETED: Emits final ScanFinalSummary over IPC                 |
+-----------------------------------------------------------------------------------+
```

---

## 2. Key Modules & Responsibilities

1. **`ScanPipelineEngine`** (`src/main/services/pipeline/scan-pipeline-engine.ts`)
   - Singleton coordinator managing scan state (`DISCOVERING`, `SCANNING`, `EXTRACTING_METADATA`, `UPDATING_DATABASE`, `FINALIZING`, `COMPLETED`, `PAUSED`, `CANCELLED`).
   - Generates unique session IDs (`scan_${Date.now()}_${rand}`).
   - Emits progress via `UIUpdateQueue` throttled to 250ms (4 updates/sec).

2. **`AsyncStreamScanner`** (`src/main/services/pipeline/async-stream-scanner.ts`)
   - Uses Node `fs.promises.readdir` with `withFileTypes: true` to recursively stream files without constructing huge in-memory arrays.

3. **`MetadataWorkerPool`** (`src/main/workers/metadata-worker-pool.ts`)
   - Spawns and manages 4 dedicated `worker_threads` running `metadata.worker.ts`.

4. **`EventLoopMonitor`** (`src/main/services/pipeline/event-loop-monitor.ts`)
   - Samples main thread delay every 500ms. If event loop lag > 100ms, automatically yields execution via `await setImmediate()` and reduces metadata worker concurrency from 4 to 2 workers.

---

## 3. Interactive Scan Controls

Users can control active background scans from the floating Task Manager widget or full Scan Dashboard modal:
- **Pause / Resume**: Suspends file processing and holds queue position.
- **Cancel**: Intercepts active workers and clears queue cleanly.
- **Force Rescan**: Forces re-probing of metadata across all library files.
- **Rebuild Metadata**: Probes updated audio/video stream details.
- **Rebuild Thumbnails**: Regenerates video poster artwork images.
- **Retry Failed**: Retries failed files from previous indexing attempts.
