# Developer & Architectural Frequently Asked Questions (FAQ)

### Q: Why does LocalFlix use worker_threads instead of Electron web workers?
**A**: Node.js `worker_threads` run directly inside the main Node runtime with access to native C++ bindings (`ffprobe`, `sharp`, `fs.promises`). This offloads heavy file probing completely off Electron's main process event loop.

---

### Q: How is Windows "Not Responding" prevented during 10,000 video scans?
**A**: `EventLoopMonitor` samples Node event loop delay using `setImmediate()` every 500ms. In `ScanPipelineEngine`, micro-task `await setImmediate()` calls yield control back to Chromium's native window message dispatch loop after every 10 files processed.

---

### Q: How does Safe Library Removal prevent database corruption?
**A**: Folder removal executes an atomic `prisma.$transaction([])` sequence that deletes foreign key records in strict order (`VideoTag` -> `PlaylistItem` -> `WatchHistory` -> `Video` -> `Folder`) and unlinks poster thumbnails from disk, guaranteeing zero orphan rows.
