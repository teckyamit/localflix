# Task Manager & Scan Dashboard Guide

This document details the background Task Manager widget, Scan Dashboard modal, real-time metrics grid, and stage transitions in **LocalFlix**.

---

## 1. User Interface Components

### A. Floating Task Manager Widget (`GlobalTaskManagerWidget.tsx`)
- Persistent floating task widget located in the bottom-right corner of the application interface.
- Visible across all pages (Home, Movies, TV Shows, Search, Settings) without obstructing video playback.
- Displays:
  - Active Session ID & Stage badge (`Scanning`, `Extracting Metadata`, `Updating DB`).
  - Throughput Speed (`142 videos/min`).
  - Progress Ring (%) and Estimated Time Remaining (ETA).
  - Quick action controls (Pause, Resume, Cancel, Open Dashboard).
- **Flicker-Free Completion Summary**: When progress reaches `COMPLETED`, displays a summary card (`✓ Scan Completed, 711 Videos Indexed, 27.32 GB, Completed in 02m 18s`) for 4 seconds before smoothly fading out (`opacity-0 animate-fade-out`).

### B. Full Scan Dashboard Drawer Modal (`ScanDashboardModal.tsx`)
- Comprehensive background indexing dashboard launched by clicking the task widget or toolbar icon.
- Features:
  - **Metrics Grid**: Folders Scanned, Videos Found, Metadata Processed, Thumbnails Generated, DB Batches.
  - **Worker Pool Allocation Cards**: Metadata Workers (`4/4`) & Thumbnail Workers (`2/2`).
  - **Stall & Long-Running File Banner**: Auto-detects files taking longer than 30s and offers "Skip File".
  - **Action Toolbar**: Force Rescan, Rebuild Metadata, Rebuild Thumbnails, Retry Failed.

---

## 2. Stage Lifecycle & Deterministic State Machine

```
Queued -> Preparing -> Discovering -> Extracting Metadata -> Updating DB -> Finalizing -> Completed -> Fade-Out -> Destroy
```

1. **Deterministic Guard**: Once a session reaches `COMPLETED`, `GlobalTaskManagerWidget` marks `dismissedSessionId`. Any stray IPC events emitted after completion are safely ignored.
2. **Memoization**: Wrapped in `React.memo` and primitive Zustand selectors to prevent unnecessary re-rendering of surrounding UI components.
