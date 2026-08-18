# LocalFlix

[![Version](https://img.shields.io/badge/version-1.0.0-rose.svg)](./src/shared/version.ts)
[![Electron](https://img.shields.io/badge/Electron-34.0.0-blue.svg)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-18.3.1-61dafb.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue.svg)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-6.1.0-2D3748.svg)](https://www.prisma.io/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4.16-38bdf8.svg)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](./LICENSE)

**LocalFlix** is a high-performance, offline-first desktop media center and video streaming application built with **Electron**, **React**, **TypeScript**, and **Prisma SQLite**. It catalogs, indexes, organizes, and plays local video collections with zero window freezes and fluid 60 FPS UI performance.

---

## Overview

LocalFlix brings the sleek, modern experience of cloud streaming platforms to your **offline, locally stored media**. 

### Why LocalFlix?
- **The Problem**: Traditional desktop video players lack modern library management, automated classification, and seamless resume states. Meanwhile, remote media servers often require complex setups, network configurations, or cloud accounts.
- **The Solution**: LocalFlix provides a zero-configuration, standalone desktop application that runs directly on your computer. It scans local storage, automatically categorizes movies, TV series, music videos, and study courses, extracts poster thumbnails, and tracks your watch history—all completely offline.

---

## Key Features

- **Multi-Threaded Background Indexing**: Offloads folder traversal, `ffprobe` metadata extraction, and `sharp` thumbnail rendering to dedicated Node.js `worker_threads`, keeping the main process and React UI responsive under heavy workloads.
- **Node.js Event Loop Protection**: Samples event loop delay every 500ms using `setImmediate()` to ensure the UI stays smooth and OS "Not Responding" freezes never occur.
- **Local HTTP 206 Streaming Engine**: Built-in Express streaming server supporting HTTP partial content range headers (`206 Partial Content`), enabling instant video seeking and minimal memory footprint.
- **Automated Media Classifier**: Intelligent multi-stage filename and directory parser that detects Movies, TV Show episodes (Season/Episode syntax), Music Videos, and Study/Tutorial collections.
- **Multi-Profile Experience**: Separate user profiles (e.g. Entertainment, Study, Custom) with isolated watch progress, playlists, tags, and library paths.
- **Resume & Progress Tracking**: Automatically saves exact playback timestamps and completion status with an interactive Resume Playback dialog.
- **Playlists & Tagging**: Create custom playlists, mark favorites, organize videos with color-coded tags, and filter by resolution, genre, or duration.
- **Theming & Design Tokens**: Full support for Dark (Default), Light, OLED Black, and Midnight Blue themes with custom accent colors.
- **Interactive Task Manager**: Floating Steam/Plex-style task widget with live indexing throughput (items/min), progress percentages, and scan controls.
- **In-App Living Documentation**: Integrated Feature Center (`/features`) displaying release history, architecture specs, performance telemetry, and developer roadmap.
- **Developer Diagnostic Overlay**: Toggle real-time diagnostic telemetry (Renderer FPS, Event Loop Delay, Worker Pool Allocation, IPC message rate) anytime with <kbd>Ctrl+Shift+D</kbd>.

---

## Application Previews & Screenshots

> *Screenshots showcase the modern dark-themed interface, interactive task manager, and media catalog.*

| Home & Continue Watching | Media Library Grid |
| :---: | :---: |
| ![Home View](docs/assets/screenshot-home.png) | ![Library Grid](docs/assets/screenshot-library.png) |
| *Hero banner, continue watching carousel, and recently added media* | *Virtual grid with resolution badges, duration, and smart filters* |

| Video Player & Controls | Background Indexing Task Manager |
| :---: | :---: |
| ![Video Player](docs/assets/screenshot-player.png) | ![Task Manager](docs/assets/screenshot-tasks.png) |
| *Custom HTML5 player with resume timestamps & shortcut controls* | *Real-time worker thread throughput, progress bars, and scan controls* |

---

## Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Desktop Shell** | [Electron 34](https://www.electronjs.org/) | Cross-platform desktop runtime, IPC ContextBridge |
| **Frontend Framework** | [React 18](https://react.dev/) + [TypeScript 5.7](https://www.typescriptlang.org/) | Component-driven, strictly typed UI layer |
| **State Management** | [Zustand 4.5](https://github.com/pmndrs/zustand) | Centralized, reactive state stores with selector memoization |
| **Styling & Design System** | [Tailwind CSS 3.4](https://tailwindcss.com/) + CSS Tokens | Custom HSL design tokens, responsive layouts, glassmorphism |
| **Database & ORM** | [SQLite](https://www.sqlite.org/) + [Prisma ORM 6.1](https://www.prisma.io/) | Fast, transactional relational storage in user AppData |
| **Streaming Server** | [Express 4](https://expressjs.com/) | Local HTTP 206 range request streaming daemon |
| **Concurrency** | Node.js `worker_threads` | Isolated metadata worker pool and thumbnail generation |
| **Media Probing** | `ffmpeg-static` / `ffprobe-static` / `fluent-ffmpeg` | Audio/video stream extraction and metadata analysis |
| **Image Processing** | [Sharp 0.33](https://sharp.pixelplumbing.com/) | Fast thumbnail generation and WebP poster compression |
| **Build & Packaging** | [Vite 5](https://vitejs.dev/) + [electron-builder 24](https://www.electron.build/) | Fast HMR dev server & NSIS Windows installers |

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           ELECTRON RUNTIME                              │
│                                                                         │
│  ┌─────────────────────────┐           ┌─────────────────────────────┐  │
│  │   Renderer Process      │           │     Main Process            │  │
│  │   (React 18 + Zustand)  │  ◄─────►  │     (Node.js + Electron)    │  │
│  │   - UI Components       │    IPC    │     - Window Management     │  │
│  │   - Page Routing        │  Context  │     - Express 206 Server    │  │
│  │   - Video Player Controls│  Bridge  │     - Prisma SQLite Client  │  │
│  └─────────────────────────┘           └──────────────┬──────────────┘  │
│                                                       │                 │
│                                              Worker Thread Pool         │
│                                                       ▼                 │
│                                        ┌─────────────────────────────┐  │
│                                        │  Metadata & Thumbnail Pool  │  │
│                                        │  - ffprobe stream analysis  │  │
│                                        │  - sharp image extraction   │  │
│                                        │  - MediaClassifier Engine   │  │
│                                        └─────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Getting Started

### Prerequisites
- **Node.js**: v20.x or v22.x LTS
- **npm**: v10.x or higher
- **Git**

### Installation

1. **Clone the repository**:
   ```bash
   git clone https://github.com/your-username/localflix.git
   cd localflix
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Generate Prisma Client**:
   ```bash
   npm run prisma:generate
   ```

4. **Launch Development Server**:
   ```bash
   npm run dev
   ```

### Production Build & Packaging

```bash
# Type check and build bundles fast
npm run build:fast

# Package production Windows installer (NSIS & Portable EXE)
npm run build
```

The production executables will be output to the `release/` directory.

---

## Project Structure

```
LocalFlix/
├── docs/                        # Architecture guides, API reference, & manuals
├── prisma/                      # Prisma ORM schema & migrations
│   ├── schema.prisma            # Relational models (Profile, Video, Folder, Playlist)
│   └── migrations/              # SQLite database schema migration history
├── src/
│   ├── main/                    # Electron Main Process & Backend Services
│   │   ├── main.ts              # Electron entry point & lifecycle handlers
│   │   ├── preload.ts           # Secure ContextBridge IPC whitelist
│   │   ├── db.ts                # Prisma singleton instance
│   │   ├── server.ts            # Local HTTP 206 video streaming server
│   │   ├── controllers/         # IPC message routers
│   │   ├── repositories/        # Database access layer
│   │   ├── services/            # Core business services (Scanner, History, Stats)
│   │   │   └── pipeline/        # Multi-stage background scan engine
│   │   └── workers/             # Node.js worker_threads (metadata.worker.ts)
│   │
│   ├── shared/                  # Shared Types, Classifier & Versioning
│   │   ├── services/            # MediaClassifier (Movies, TV, Music, Clips)
│   │   ├── developerHub.ts      # Living documentation models
│   │   └── version.ts           # Semantic version info (v1.0.0)
│   │
│   └── renderer/                # React 18 User Interface
│       └── src/
│           ├── App.tsx          # App router, global modal overlays & telemetry
│           ├── main.tsx         # React root mount
│           ├── index.css        # CSS design tokens, HSL palettes & animations
│           ├── pages/           # Pages (Home, Library, Player, Playlists, etc.)
│           ├── components/      # Modular UI components
│           │   ├── common/      # Reusable cards, buttons, modals, widgets
│           │   ├── onboarding/  # First launch guide & spotlight overlay
│           │   └── profile/     # Profile management dialogs
│           ├── stores/          # Zustand stores (useMediaStore, usePlayerStore)
│           └── utils/           # Time formatters, title parsers, search helpers
└── tests/                       # Vitest unit and integration test suite
```

---

## Usage Guide

1. **First Launch**: When launching LocalFlix for the first time, choose or create a user profile (e.g. *Personal*, *Movies*, or *Study*).
2. **Add Library Folders**: Open **Library** or click **Add Folder** to select any local directories containing video or audio files.
3. **Background Scanning**: The task manager automatically scans directories recursively, extracting durations, codecs, resolutions, and poster thumbnails in background worker threads.
4. **Browse & Filter**: Filter your library by Media Type (Movies, TV Shows, Music Videos), Genre, Year, Tags, or Resolution (4K, 1080p, 720p).
5. **Playback**: Click any title to open the native player. Adjust playback speed, volume, toggle fullscreen, or switch audio tracks.
6. **Resume Anytime**: LocalFlix remembers where you left off. Returning to previously played media presents a seamless resume prompt.
7. **Custom Playlists**: Create organized playlists for series marathons, study sessions, or music video mixes.

---

## Data & Privacy

- **100% Offline**: LocalFlix does not upload, share, or sync your video files, file paths, or viewing activity with any cloud service.
- **Local Relational Storage**: All metadata, playback history, and thumbnails reside exclusively in your local application directory (`%APPDATA%/LocalFlix`).
- **No Third-Party Trackers**: Zero telemetry trackers or analytics beacons are bundled in the application.

---

## Detailed Technical Documentation

Explore comprehensive architecture guides in the [`docs/`](./docs/README.md) directory:
- [Architecture & IPC Specifications](./docs/ARCHITECTURE.md)
- [Database Schema & Prisma ORM](./docs/DATABASE.md)
- [Background Scanner Pipeline](./docs/SCANNER.md)
- [Worker Threads Concurrency](./docs/WORKERS.md)
- [Task Manager & Scan Dashboard](./docs/TASK_MANAGER.md)
- [Performance & Event Loop Protection](./docs/PERFORMANCE.md)
- [Testing & Quality Assurance Guide](./docs/TESTING.md)
- [Development Build & Packaging](./docs/BUILD_GUIDE.md)
- [Frequently Asked Questions](./docs/FAQ.md)

---

## Known Limitations

- **Hardware Decoding**: Video codec support depends on Chromium's native hardware decoder capabilities (H.264, VP8/VP9, AV1, and supported WebM/MP4 containers).
- **Desktop Only**: LocalFlix is designed specifically as an offline desktop application for Windows (macOS and Linux builds configurable via electron-builder).

---

## License

This project is licensed under the **[MIT License](./LICENSE)**.
