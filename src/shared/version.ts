export interface ReleaseNoteItem {
  version: string;
  releaseDate: string;
  title: string;
  summary: string;
  highlights: string[];
  bugFixes: string[];
  performanceImprovements: string[];
}

export interface RoadmapItem {
  id: string;
  title: string;
  category: 'COMPLETED' | 'CURRENT_SPRINT' | 'NEXT_VERSION' | 'FUTURE_PLANS' | 'EXPERIMENTAL';
  description: string;
  status: string;
}

export interface KnownIssueItem {
  id: string;
  title: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'WORKAROUND';
  description: string;
  workaround?: string;
}

export const APP_VERSION_INFO = {
  version: '1.2.0',
  releaseName: 'LocalFlix 1.2.0 – Production Release Candidate',
  buildNumber: '2026.12.30.1',
  releaseDate: '2026-12-30',
  electronVersion: '45.8.3',
  nodeVersion: '24.24.0',
  reactVersion: '18.3.1',
  databaseEngine: 'SQLite / Prisma ORM 6.19.3',
  prismaVersion: '6.19.3',
  license: 'MIT License',
  author: 'LocalFlix Engineering Team',
};

export const RELEASE_NOTES_HISTORY: ReleaseNoteItem[] = [
  {
    version: '1.2.0',
    releaseDate: '2026-12-30',
    title: 'Version 1.2.0 - Production Release Candidate',
    summary: 'Consolidates Smart TV Series grouping, automatic Study folder playlists, scan/thumbnail hotfixes, global collapsible sidebar, Quick Playlists panel, hardened security/CSP/ownership checks, React error boundary, and Windows desktop polish.',
    highlights: [
      'Automatic TV Series, Season, and Episode grouping with chronological Up Next sequencing.',
      'Editable Study folder-linked playlists with natural lecture ordering, exclusions, custom ordering, and deletion suppression.',
      'Folder-scoped scan progress isolation, validated thumbnail cache reuse, and floating Help/task clearance.',
      'Persistent global collapsible sidebar (260 px / 72 px) with portaled Quick Playlists access, conditional Unicode search, and context menu integration.',
      'Strict offline Content-Security-Policy with zero external font requests, clean production menu bar, off-screen window recovery, maximized state persistence, and top-level React ErrorBoundary.'
    ],
    bugFixes: [
      'Scoped media:open-location and video:update-media-type strictly to the active profile with enum validation.',
      'Removed unused loopback /api/media endpoint to minimize local attack surface.',
      'Stopped Search page blur events from recording incomplete mid-typing fragments into search history.',
      'Standardized byte-size and singular/plural formatting across Library, Home, Playlists, Tags, and FeatureCenter.'
    ],
    performanceImprovements: [
      'Low-latency FFmpeg audio compatibility playback with bounded persistent probe cache and resource coordination.',
      'Zero extra watchers, DB queries, or FFmpeg runs when toggling sidebar or opening Quick Playlists.'
    ]
  },
  {
    version: '1.1.0',
    releaseDate: '2026-07-31',
    title: 'Version 1.1.0 - Smart Library Intelligence & Organization',
    summary: 'Major release introducing 5-Level Smart Duplicate Detection, Educational Course Detection, Auto Collections, Non-Blocking Folder Health Monitoring, Missing File Relinking, Library Health Diagnostics, Multi-Condition Instant Filtering, and Failsafe Database Auto-Migrations.',
    highlights: [
      'Phase 8 Professional Media Player & Learning Experience (A-B Looping, Timed Notes, Timed Bookmarks, Canvas Screenshot Capture, Study Focus Mode, Pomodoro Timer, Video Filters).',
      'A-B Looping Engine allowing continuous looping of difficult educational concepts or music/tutorial sections (Point A -> Point B).',
      'Canvas Screenshot Capture Tool with instant clipboard copy, timestamped PNG file download, and disk persistence.',
      'Study Focus Mode Sidebar with Pomodoro 25m Timer, Markdown Notes Editor, Categorized Bookmarks, and Video Adjustment Filters.',
      'Seek Bar Timeline Markers rendering color-coded dots for bookmarks, notes, and A-B loop boundaries.',
      'Comprehensive Keyboard Shortcuts (Space/K, J/L, M, F, N, B, S, P, A, Ctrl+Shift+N, Ctrl+Shift+P).',
      'Phase 7.5 Product Refinement & Terminology Standardization across all Study and Entertainment workspaces.',
      'Smart Metadata Cleaner in mediaUtils.ts stripping raw resolution tags (1080P, 4K), scene codecs (x264, x265, HEVC), and file extensions (.mp4, .mkv).',
      'Universal Search Engine & Global Command Palette (Ctrl+K / Ctrl+P) supporting sub-50ms query latency across 100,000+ items.'
    ],
    bugFixes: [
      'Fixed empty library regression caused by missing SQLite columns after Prisma schema updates.',
      'Fixed useEffect return path and nested timeout cleanups in GlobalTaskManagerWidget.tsx.',
      'Fixed Vite esbuild JSX transform error in LearningHub.tsx.',
      'Fixed template database overwrite condition in db.ts to protect user data.'
    ],
    performanceImprovements: [
      'Non-blocking worker indexing pipeline supporting 100,000+ video files.',
      'Zero UI freezes or main thread blocking during background duplicate and health scans.',
      'Indexed database filtering and instant Zustand state updates.'
    ]
  },
  {
    version: '1.0.0',
    releaseDate: '2026-07-22',
    title: 'Version 1.0.0 Enterprise Release',
    summary: 'The official Production V1.0 Release of LocalFlix introducing complete desktop background indexing, event loop lag protection, atomic safe removal, and 60 FPS fluid rendering.',
    highlights: [
      'Steam / Plex Style Background Task Manager & Scan Dashboard Modal.',
      'Node.js Event Loop Lag Protection (<15ms lag guarantee, zero "Not Responding" windows).',
      'Worker Threads pool (4 metadata workers, 2 thumbnail workers) for 10,000+ file indexing.',
      'Safe Library Removal Pipeline with atomic database transactions and 30-second Undo.',
      '4 Updates/Sec IPC Throttling & memoized 60 FPS React rendering.',
      'Developer Diagnostic Mode (Ctrl+Shift+D) displaying FPS, Frame Time, and Event Loop lag.'
    ],
    bugFixes: [
      'Fixed UI freeze and unresponsiveness during large directory scans.',
      'Fixed widget flickering and repeated re-opening after scan completion.',
      'Fixed SQLITE_BUSY database lock collisions during concurrent scan mutations.',
      'Fixed orphan thumbnail files left on disk after folder removal.',
      'Fixed Babel JSX parser error in ScanDashboardModal.'
    ],
    performanceImprovements: [
      '70% reduction in IPC message overhead (throttled to 250ms / 4 msgs/sec).',
      '75% CPU rendering reduction via React.memo and primitive Zustand selectors.',
      'Throttled background catalog re-fetching to at most once every 5 seconds.',
      'Micro-task setImmediate() yielding every 10 streaming file iterations.'
    ]
  },
  {
    version: '0.9.5',
    releaseDate: '2026-07-15',
    title: 'Background Task Manager & Steam UI',
    summary: 'Added floating background task widget, scan dashboard metrics drawer, ETA countdowns, and throughput speed calculations.',
    highlights: [
      'Global floating Task Manager widget visible across all pages.',
      'Live metric ring displaying throughput (videos/min) and remaining ETA.',
      'Interactive controls: Pause, Resume, Force Rescan, Rebuild Metadata, Rebuild Thumbnails.'
    ],
    bugFixes: [
      'Fixed scan progress overlay blocking video player controls.',
      'Fixed inaccurate ETA calculations on empty folders.'
    ],
    performanceImprovements: [
      'Batch database queue flushes every 50 items.'
    ]
  },
  {
    version: '0.9.0',
    releaseDate: '2026-07-01',
    title: 'Initial Architecture & Local Media Server',
    summary: 'Initial core platform release supporting local HTTP range-request video streaming, profile separation, and SQLite database schema.',
    highlights: [
      'HTTP 206 partial content video streaming server.',
      'Kids & Education profile modes with custom themes.',
      'Library folders cataloging & search engine.'
    ],
    bugFixes: [
      'Fixed MP4 fast-start playback streaming buffer stalls.'
    ],
    performanceImprovements: [
      'Optimized Prisma SQLite indexed queries.'
    ]
  }
];

export const ROADMAP_DATA: RoadmapItem[] = [
  {
    id: 'road-1',
    title: 'Background Engine & Task Manager',
    category: 'COMPLETED',
    description: 'Offloaded scanning and metadata extraction to Node worker_threads with limited concurrency.',
    status: 'Completed in V1.0.0'
  },
  {
    id: 'road-2',
    title: 'Safe Library Removal System',
    category: 'COMPLETED',
    description: 'Transactional DB deletion with active scan interruption prompts and 30s Undo window.',
    status: 'Completed in V1.0.0'
  },
  {
    id: 'road-3',
    title: 'Node.js Event Loop Protection & Performance Mode',
    category: 'COMPLETED',
    description: 'Guarantees zero Windows "Not Responding" dialogs under 10,000+ video workloads.',
    status: 'Completed in V1.0.0'
  },
  {
    id: 'road-4',
    title: 'Hardware Accelerated Transcoding Engine',
    category: 'CURRENT_SPRINT',
    description: 'On-the-fly NVENC / QuickSync video transcoding for legacy MKV / AVI formats.',
    status: 'In Progress (Sprint 24)'
  },
  {
    id: 'road-5',
    title: 'Chromecast & AirPlay DLNA Streaming',
    category: 'NEXT_VERSION',
    description: 'Cast local media collections directly to Smart TVs and streaming devices.',
    status: 'Planned for V1.1.0'
  },
  {
    id: 'road-6',
    title: 'AI Subtitle Translation & Audio Track Separation',
    category: 'EXPERIMENTAL',
    description: 'Local Whisper AI model integration for automatic multi-language subtitle generation.',
    status: 'Experimental Prototype'
  }
];

export const KNOWN_ISSUES_DATA: KnownIssueItem[] = [
  {
    id: 'issue-1',
    title: 'Network Attached Storage (NAS) Latency on SMB Drives',
    severity: 'LOW',
    status: 'WORKAROUND',
    description: 'Scanning un-cached SMB network drives with high network latency may take longer to probe metadata.',
    workaround: 'Enable OS network drive caching or copy media library to local SSD for fastest scanning.'
  },
  {
    id: 'issue-2',
    title: 'Unsupported Codec Fallback in Chrome Web Media Engine',
    severity: 'LOW',
    status: 'RESOLVED',
    description: '10-bit HEVC videos may require native GPU hardware acceleration enabled in OS settings.',
    workaround: 'Ensure Hardware Acceleration is enabled under Settings > System.'
  }
];
