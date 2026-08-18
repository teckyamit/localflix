# Worker Threads Architecture & Multi-Threading Guide

This document details the worker threads pool, ffprobe metadata extraction worker, thumbnail generation worker, and memory isolation model in **LocalFlix**.

---

## 1. Multi-Threading Model

LocalFlix utilizes Node.js `worker_threads` to execute expensive CPU and disk I/O tasks off Electron's main process thread:

```
Electron Main Thread
       |
       +---> MetadataWorkerPool (4 x worker_threads executing metadata.worker.ts)
       |
       +---> ThumbnailService (2 x worker_threads executing ffmpeg / sharp)
```

---

## 2. Worker Implementations

### A. Metadata Worker (`src/main/workers/metadata.worker.ts`)
- **Compiled Output**: `dist-electron/metadata.worker.js` (bundled via `vite.config.ts`).
- **Function**: Spawns `ffprobe` as an asynchronous child process to parse video stream info:
  - Duration, Width, Height, Video Codec, Audio Codec, Resolution (4K, 1080p, 720p).
  - Title, Artist, Album, Year, Genre metadata tags.
- **Message Protocol**: Communicates via `parentPort.postMessage({ id, status: 'SUCCESS', metadata })`.

### B. Thumbnail Worker (`src/main/services/thumbnail.service.ts`)
- **Function**: Generates poster artwork thumbnails at 20% video timestamp.
- **Resizing**: Uses `sharp` for fast WebP image compression and memory-efficient disk storage.

---

## 3. Worker Safety & Resource Cleanup

1. **Concurrency Control**: Pool limits active metadata workers to 4 and thumbnail workers to 2.
2. **Adaptive Concurrency**: If `EventLoopMonitor` detects main process lag > 100ms, metadata worker concurrency drops to 2 temporarily until lag clears.
3. **Safe Worker Termination**: In `SafeRemovalService.stopWorkers()`, active worker threads are cleanly terminated via `worker.terminate()` to release open file handles.
