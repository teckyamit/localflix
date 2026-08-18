export interface TourStep {
  id: number;
  title: string;
  subtitle: string;
  description: string;
  targetSelector: string;
  route?: string;
  requiredAction: 'click' | 'type' | 'interact-player' | 'right-click' | 'press-space' | 'click-favorite' | 'click-next' | 'finish';
  targetValue?: string;
  actionPrompt: string;
  animationType?: 'fade' | 'bounce' | 'pulse' | 'spotlight';
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 1,
    title: "Sidebar Navigation",
    subtitle: "Command Center",
    description: "This is your main navigation panel. Seamlessly switch between Home, Search, Library, Playlists, Tags, Statistics, and Settings.",
    targetSelector: '[data-tour="sidebar-home"]',
    route: '/home',
    requiredAction: 'click',
    actionPrompt: 'Click "Home" in the sidebar to proceed.',
    animationType: 'spotlight'
  },
  {
    id: 2,
    title: "Instant Search Engine",
    subtitle: "Search Anything",
    description: "Filter instantly by Title, Folder, Playlist, Tags, Resolution, or Duration with real-time regex-safe matching.",
    targetSelector: '[data-tour="search-input"]',
    route: '/search',
    requiredAction: 'type',
    targetValue: 'Movie',
    actionPrompt: 'Type "Movie" in the search box to continue.',
    animationType: 'pulse'
  },
  {
    id: 3,
    title: "Media Card Controls",
    subtitle: "Interactive Cards",
    description: "Every card shows rich metadata: High-res thumbnail, resolution, duration badges, favorite hearts, and progress indicators.",
    targetSelector: '[data-tour="video-card-first"]',
    route: '/library',
    requiredAction: 'click',
    actionPrompt: 'Click on a video card to launch playback.',
    animationType: 'bounce'
  },
  {
    id: 4,
    title: "Professional Video Player",
    subtitle: "Theatre Experience",
    description: "Full controls: Play, Pause, Fullscreen, Volume, Picture-in-Picture, Speed Multipliers ($0.5x$-$2.0x$), Subtitles, and HUD overlays.",
    targetSelector: '[data-tour="player-overlay"]',
    requiredAction: 'interact-player',
    actionPrompt: 'Play, pause, or press Space/F to continue.',
    animationType: 'spotlight'
  },
  {
    id: 5,
    title: "Continue Watching",
    subtitle: "Instant Resume",
    description: "Whenever you pause or exit, your playback position is automatically persisted to SQLite. Resume playback instantly anytime!",
    targetSelector: '[data-tour="continue-watching-row"]',
    route: '/home',
    requiredAction: 'click-next',
    actionPrompt: 'Click Next to continue.',
    animationType: 'pulse'
  },
  {
    id: 6,
    title: "Custom Playlists",
    subtitle: "Curate & Organize",
    description: "Group offline videos into custom playlists. Drag & drop to reorder, pin to sidebar, or export for external backups.",
    targetSelector: '[data-tour="playlists-nav"]',
    route: '/playlists',
    requiredAction: 'click',
    actionPrompt: 'Click "Playlists" in the sidebar.',
    animationType: 'bounce'
  },
  {
    id: 7,
    title: "Favorite Collections",
    subtitle: "One-Tap Bookmarks",
    description: "Click the Heart icon on any video card or player interface to instantly bookmark it into your Favorites section.",
    targetSelector: '[data-tour="favorite-btn"]',
    route: '/home',
    requiredAction: 'click-favorite',
    actionPrompt: 'Click the Heart icon on a video card.',
    animationType: 'pulse'
  },
  {
    id: 8,
    title: "Custom Tagging Engine",
    subtitle: "Smart Categorization",
    description: "Assign color-coded tags like Marvel, Anime, Courses, Python, or Comedy to multi-select video items.",
    targetSelector: '[data-tour="tags-nav"]',
    route: '/tags',
    requiredAction: 'click',
    actionPrompt: 'Click "Tags" in the sidebar.',
    animationType: 'spotlight'
  },
  {
    id: 9,
    title: "Directory Watcher & Folders",
    subtitle: "Automated Directory Sync",
    description: "Background file watchers monitor target folders. New files, renames, and deletions sync automatically without app restarts.",
    targetSelector: '[data-tour="settings-folders"]',
    route: '/settings',
    requiredAction: 'click-next',
    actionPrompt: 'Click Next to continue.',
    animationType: 'spotlight'
  },
  {
    id: 10,
    title: "Telemetry & Statistics",
    subtitle: "Library Insights",
    description: "View total videos cataloged, cumulative watch hours, storage footprint, top resolution distributions, and flex bar charts.",
    targetSelector: '[data-tour="statistics-nav"]',
    route: '/statistics',
    requiredAction: 'click',
    actionPrompt: 'Click "Statistics" in the sidebar.',
    animationType: 'bounce'
  },
  {
    id: 11,
    title: "Context Menu Actions",
    subtitle: "Quick Actions",
    description: "Right-click any video card for rapid operations: Play, Favorite, Add to Playlist, Rename, Copy File Path, or Remove.",
    targetSelector: '[data-tour="video-card-first"]',
    route: '/library',
    requiredAction: 'right-click',
    actionPrompt: 'Right-click a video card to open the context menu.',
    animationType: 'pulse'
  },
  {
    id: 12,
    title: "Power Keyboard Shortcuts",
    subtitle: "Keyboard Control",
    description: "Control playback effortlessly: Space (Play/Pause), F (Fullscreen), Left/Right Arrows (Seek 5s), M (Mute), Esc (Exit Player).",
    targetSelector: '[data-tour="shortcuts-trigger"]',
    requiredAction: 'press-space',
    actionPrompt: 'Press Spacebar on your keyboard.',
    animationType: 'spotlight'
  },
  {
    id: 13,
    title: "Settings & Backups",
    subtitle: "Preferences & Backup",
    description: "Customize theme appearance, accent hues, playback defaults, database backup exports, and onboarding preferences.",
    targetSelector: '[data-tour="settings-nav"]',
    route: '/settings',
    requiredAction: 'click-next',
    actionPrompt: 'Click Next to view final summary.',
    animationType: 'spotlight'
  },
  {
    id: 14,
    title: "🎉 Your Media Center is Ready!",
    subtitle: "Setup Complete",
    description: "Congratulations! You have completed the interactive tour. Enjoy your premium local streaming experience.",
    targetSelector: 'none',
    requiredAction: 'finish',
    actionPrompt: 'Click "Go to Library" to get started.',
    animationType: 'bounce'
  }
];
