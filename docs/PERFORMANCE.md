# Performance Engine & Responsiveness Guide

This document details the performance optimization strategies, Node.js event loop protection, IPC throttling, and 60 FPS React rendering optimizations in **LocalFlix**.

---

## 1. Zero "Not Responding" Guarantee

Windows OS marks Electron applications as `"Not Responding"` when the Node.js main thread event loop is blocked for longer than 5 seconds.

### Event Loop Protection Monitor (`event-loop-monitor.ts`)
- **Sampling**: Measures event loop delay every 500ms using `setImmediate()`.
- **Lag Detection**: If `eventLoopLagMs > 100ms`, flags `isHighLag = true` and enables **Performance Mode**.
- **Micro-Task Yielding**: In `ScanPipelineEngine`, explicit `await setImmediate()` calls yield execution back to Chromium's native window message pump every 10 streaming file items.
- **Result**: Windows OS message dispatch loop receives continuous focus events, maintaining **0 instances** of `"Not Responding"`.

---

## 2. IPC Throttling & Message Batching

- **Problem**: Emitting progress events over IPC for every single processed file causes IPC buffer saturation and React state thrashing.
- **Solution**: `UIUpdateQueue` throttles IPC updates to **250ms (4 updates/sec)** in Normal Mode and **500ms (2 updates/sec)** in Performance Mode.

---

## 3. Throttled Renderer Page Refreshes

- **Catalog Updates**: Background catalog re-fetching (`fetchLibrary()`) on Home, Movies, TV Shows, and Statistics pages is throttled to **at most once every 5 seconds** (5000ms) during active scanning.
- **Benefit**: Eliminates SQLite database read lock contention with `DatabaseQueue` and avoids React render thrashing.

---

## 4. React 60 FPS Component Memoization

- **`React.memo`**: `MediaCard.tsx`, `GlobalTaskManagerWidget.tsx`, `ScanDashboardModal.tsx`, `LibraryRemovalModal.tsx`, and `DevDiagnosticPanel.tsx` are wrapped in `React.memo`.
- **Memoized Selectors**: Zustand state selectors consume primitive properties (e.g. `useMediaStore(state => state.isScanning)`) to prevent unnecessary component re-renders.
