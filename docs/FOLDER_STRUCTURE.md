# Directory Map & Folder Boundaries Guide

This document defines the file system structure, module boundaries, naming conventions, and code placement guidelines for **LocalFlix**.

---

## 1. Directory Tree Map

```
LocalFlix/
├── docs/                        # Project Knowledge Base & Architecture Guides
├── prisma/                      # Prisma ORM Schema & SQLite Database Migrations
│   └── schema.prisma
├── src/
│   ├── main/                    # Electron Main Process & Native Node Services
│   │   ├── main.ts              # Electron App Entry Point & Window Management
│   │   ├── preload.ts           # ContextBridge IPC API Exposure
│   │   ├── db.ts                # Singleton Prisma Database Connection Pool
│   │   ├── server.ts            # Local HTTP Streaming Server (Express, Range 206)
│   │   ├── controllers/         # Main Process IPC Request Handlers
│   │   ├── repositories/        # Database Data Access Repositories
│   │   ├── services/            # Main Services (SafeRemoval, Metadata, Watcher)
│   │   │   └── pipeline/        # Scan Engine (ScanPipelineEngine, EventLoopMonitor, UIUpdateQueue)
│   │   └── workers/             # Node.js worker_threads (metadata.worker.ts)
│   │
│   ├── shared/                  # Shared Types, Interfaces & Version Metadata
│   │   └── version.ts           # Semantic Versioning (v1.0.0), Changelog & Roadmap
│   │
│   └── renderer/                # React 18 Renderer Process
│       └── src/
│           ├── App.tsx          # Router Setup, Page Layouts & Global Overlays
│           ├── main.tsx         # React Root DOM Mount Point
│           ├── index.css        # Global CSS Tokens, HSL Design Tokens & Animations
│           ├── pages/           # Primary Page Views (Home, Library, Player, FeatureCenter, etc.)
│           ├── components/      # Reusable React UI Components
│           │   ├── common/      # Global Common Widgets (GlobalTaskManagerWidget, DevDiagnosticPanel)
│           │   ├── onboarding/  # First Launch Tour & Spotlight Overlay
│           │   └── profile/     # Profile Selection & Management Modals
│           ├── stores/          # Zustand State Stores (useMediaStore, usePlayerStore, etc.)
│           ├── config/          # Profile Configuration & Navigation Rules
│           └── utils/           # Utility Helper Functions
```

---

## 2. Code Placement Guidelines

- **Add to `src/main/`**: Desktop OS integration, Node `fs` / `child_process` execution, worker thread logic, SQLite database queries.
- **Add to `src/renderer/src/pages/`**: Primary top-level route views.
- **Add to `src/renderer/src/components/common/`**: Shared, reusable UI widgets consumable across multiple pages.
- **Add to `src/shared/`**: Common TypeScript interfaces, types, constants, and version data shared between Main and Renderer.
