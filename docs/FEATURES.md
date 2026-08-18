# Complete Feature Catalog & Capabilities Matrix

This document provides a comprehensive catalog of all features implemented in **LocalFlix Version 1.0**.

---

## Feature Matrix

| Feature | Description | Status | Version Introduced |
| :--- | :--- | :--- | :--- |
| **Background Indexing Engine** | Non-blocking recursive folder scanning with ffprobe worker threads | **Active** | V1.0.0 |
| **Event Loop Protection** | Node main thread lag sampling (<15ms lag guarantee, 0 "Not Responding" windows) | **Active** | V1.0.0 |
| **Background Task Manager** | Steam/Plex style floating widget with throughput speed (items/min) & ETA countdowns | **Active** | V1.0.0 |
| **Scan Dashboard Modal** | Interactive metrics drawer with worker pool cards & stall file skipping | **Active** | V1.0.0 |
| **Safe Library Removal** | Intercepts active scans, acquires locks, unlinks thumbnails, & executes atomic DB deletion | **Active** | V1.0.0 |
| **Local Video Streaming** | HTTP 206 range-request video server supporting instant seeking & subtitle tracks | **Active** | V0.9.0 |
| **Profile Isolation** | Separate profile configurations for Adult, Kids, and Education modes | **Active** | V0.9.0 |
| **Feature Center** | Integrated in-app center (`/features`) displaying What's New, Release Notes, & Roadmap | **Active** | V1.0.0 |
| **Dev Diagnostics Overlay** | Toggled via `<Ctrl+Shift+D>` displaying FPS, Frame Time, Event Loop Lag, & Workers | **Active** | V1.0.0 |
| **4 Updates/Sec IPC Throttling** | Throttled progress emissions over IPC to 250ms, eliminating IPC starvation | **Active** | V1.0.0 |
