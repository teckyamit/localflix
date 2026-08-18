# LocalFlix Product Roadmap & Future Vision

This document outlines the product vision, completed milestones, current sprint goals, and future release plans for **LocalFlix**.

---

## Roadmap Milestones

### Completed (Version 1.0.0)
- [x] Non-blocking worker threads pipeline (`worker_threads`).
- [x] Node.js Event Loop Protection Monitor (<15ms lag guarantee).
- [x] Steam/Plex style floating background task widget & Scan Dashboard drawer.
- [x] Safe Library Removal System with atomic DB transactions and 30s Undo.
- [x] 4 updates/sec IPC throttling & memoized 60 FPS React rendering.
- [x] Integrated Feature Center page (`/features`) & Dev Diagnostic Panel (`<Ctrl+Shift+D>`).

### Current Sprint (Version 1.0.x Patches)
- [ ] Automated disk space monitoring for thumbnail storage directory.
- [ ] Expanded subtitle encoding detection (SRT, VTT, ASS/SSA styling).

### Next Major Release (Version 1.1.0)
- [ ] **Hardware-Accelerated Transcoding**: On-the-fly NVENC / QuickSync transcoding for legacy AVI / MKV codecs.
- [ ] **DLNA / Chromecast Streaming**: Cast media collections directly to Smart TVs and Chromecast devices.

### Long-Term Vision (Version 2.0.0)
- [ ] **Local AI Speech Recognition**: Whisper AI integration for automatic multi-language subtitle generation.
- [ ] **Multi-Device Library Sync**: Peer-to-peer catalog synchronization across local network instances.
