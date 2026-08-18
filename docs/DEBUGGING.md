# Debugging, Diagnostics & Log Inspection Guide

This document details developer diagnostics, real-time FPS sampling, event loop lag monitoring, and log file locations for **LocalFlix**.

---

## 1. Dev Diagnostic Panel (`<Ctrl+Shift+D>`)

Pressing `<Ctrl+Shift+D>` anywhere in the application toggles the diagnostic overlay:
- **Renderer FPS Sampler**: Real-time FPS (60 FPS target) & Frame Time (ms).
- **Node Event Loop Lag**: Main thread lag (ms).
- **Performance Mode**: Displays `NORMAL` vs `PERFORMANCE_MODE`.
- **Worker Allocation**: Metadata Workers (`4/4`) & Thumbnail Workers (`2/2`).
- **IPC Frequency**: Emission rate (`4 msgs/sec`).

---

## 2. Main Process Log Inspection

- **Console Output**: Logged with subsystem prefixes (`[ScanPipelineEngine]`, `[SafeRemovalService]`, `[EventLoopMonitor]`).
- **Database Logs**: SQLite database queries logged during debug mode.
