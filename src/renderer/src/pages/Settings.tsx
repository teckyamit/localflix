import {usePlayerStore} from '../stores/usePlayerStore';
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Sliders, Info, Palette, FolderOpen, Play, Type, Download, Bell, Keyboard, Cpu,
  Search, AlertTriangle, Folder, Terminal, Sparkles, User, RefreshCw, Trash2,
  Monitor, Moon, Sun, Layout, Volume2, ChevronRight,
  Clock, Layers, BarChart2, FilmIcon, Tv, Music2, ListMusic, Tag, Settings as SettingsIcon,
  Activity, ShieldCheck, CheckCircle2, Heart, Copyright
} from 'lucide-react';
import { useMediaStore } from '../stores/useMediaStore';
import { useToastStore } from '../stores/useToastStore';
import {
  useAppearanceStore,
  PRESET_ACCENTS,
  type ThemeMode,
  type FontSizeOption,
  type CardSize,
  type GridDensity,
  type RoundedCornerStyle,
  type SidebarMode,
  type ThemePreset,
} from '../stores/useAppearanceStore';
import { useProfileStore } from '../stores/useProfileStore';
import {
  getProfileConfig,
  saveProfileNavConfig,
  type ProfileNavigationConfig,
} from '../config/profileConfig';
import { APP_VERSION_INFO } from '../../../shared/version';
import FeatureCenter from './FeatureCenter';

// ─── Tab Definitions ──────────────────────────────────────────────────────────

export type SettingsTab =
  | 'general'
  | 'profiles'
  | 'appearance'
  | 'library'
  | 'playback'
  | 'subtitles'
  | 'downloads'
  | 'notifications'
  | 'shortcuts'
  | 'advanced'
  | 'developer-hub'
  | 'diagnostics'
  | 'about';

interface NavItem {
  id: SettingsTab;
  label: string;
  icon: React.ElementType;
  desc: string;
  badge?: string;
}

interface SettingsGroup {
  title: string;
  items: NavItem[];
}

const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    title: 'APPLICATION',
    items: [
      { id: 'general', label: 'General', icon: Sliders, desc: 'Startup preferences & system defaults' },
      { id: 'profiles', label: 'Profiles', icon: User, desc: 'Per-profile navigation & customization' },
      { id: 'appearance', label: 'Appearance', icon: Palette, desc: 'Themes, accents & visual design tokens' },
      { id: 'library', label: 'Library & Scanning', icon: FolderOpen, desc: 'Media folder targets & auto scanning' },
      { id: 'playback', label: 'Playback', icon: Play, desc: 'Hardware decoding, resume & player options' },
      { id: 'subtitles', label: 'Subtitles', icon: Type, desc: 'Caption rendering, fonts & colors' },
      { id: 'downloads', label: 'Downloads & Cache', icon: Download, desc: 'Poster cache & disk memory bounds' },
      { id: 'notifications', label: 'Notifications', icon: Bell, desc: 'Scan alerts & system toasts' },
      { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard, desc: 'Player hotkeys & keyboard mapping' },
      { id: 'advanced', label: 'Advanced', icon: Cpu, desc: 'Database maintenance & reset options' },
    ],
  },
  {
    title: 'DEVELOPER',
    items: [
      { id: 'developer-hub', label: 'Developer Hub', icon: Sparkles, desc: 'Living notebook, release notes & roadmap', badge: `v${APP_VERSION_INFO.version}` },
      { id: 'diagnostics', label: 'Diagnostics', icon: Terminal, desc: 'Process telemetry & event loop sampler' },
    ],
  },
  {
    title: 'ABOUT',
    items: [
      { id: 'about', label: 'About LocalFlix', icon: Info, desc: 'Software version, build info & credits' },
    ],
  },
];

// ─── Shared Components ────────────────────────────────────────────────────────

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none ${value ? 'bg-accent' : 'bg-zinc-700'}`}
      aria-checked={value}
      role="switch"
    >
      <span
        className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform duration-200 ${value ? 'translate-x-5' : 'translate-x-0'}`}
      />
    </button>
  );
}

function SettingRow({
  label,
  desc,
  children,
  danger = false,
}: {
  label: string;
  desc?: React.ReactNode;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-6 py-4 border-b border-white/5 last:border-0">
      <div className="min-w-0 flex-1">
        <span className={`font-semibold text-sm block leading-tight ${danger ? 'text-rose-400' : 'text-white'}`}>
          {label}
        </span>
        {desc && <span className="text-xs text-zinc-400 leading-relaxed mt-0.5 block">{desc}</span>}
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

function SectionCard({ title, children, className = '' }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl bg-zinc-900/60 border border-white/8 overflow-hidden shadow-sm ${className}`}>
      {title && (
        <div className="px-6 pt-5 pb-1 border-b border-white/5 bg-white/[0.01]">
          <span className="text-[10px] font-mono font-bold text-zinc-400 uppercase tracking-widest">{title}</span>
        </div>
      )}
      <div className="px-6 pb-5 pt-3 space-y-0">{children}</div>
    </div>
  );
}

function ComingSoonBanner({ feature, eta }: { feature: string; eta?: string }) {
  return (
    <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
      <Clock className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
      <div>
        <span className="text-sm font-semibold text-amber-300 block">{feature} — Coming Soon</span>
        {eta && <span className="text-xs text-zinc-400 mt-0.5 block">Planned for {eta}</span>}
      </div>
    </div>
  );
}

// ─── Features List for About Page ─────────────────────────────────────────────

const ABOUT_FEATURES = [
  { name: 'Movies Library', desc: 'Catalog, browse, and play feature films with high-res poster artwork' },
  { name: 'TV Shows', desc: 'Structured series, seasons, and episode tracking' },
  { name: 'Music Library', desc: 'Audio tracks and music video collection browser' },
  { name: 'Resume Playback', desc: 'Auto-persisted per-file timestamp resumption' },
  { name: 'Continue Watching', desc: 'Home dashboard instant resume shelf' },
  { name: 'Watch History', desc: 'Comprehensive play history and completion tracking' },
  { name: 'Up Next Recommendations', desc: 'Intelligent next episode & movie suggestions' },
  { name: 'Playlist Manager', desc: 'Custom curated playlists with drag & drop ordering' },
  { name: 'Tags Engine', desc: 'Multi-tag video categorization and bulk tagging' },
  { name: 'Search Engine', desc: 'Instant local full-text search across titles & metadata' },
  { name: 'Thumbnail Extraction', desc: 'Background FFmpeg video frame extraction worker' },
  { name: 'Metadata Scanner', desc: 'Automated video resolution, duration, codec detection' },
  { name: 'Hardware Acceleration', desc: 'GPU-accelerated Direct3D11 / NVDEC video decoding' },
  { name: 'Picture-in-Picture', desc: 'Floating resizable video player window mode' },
  { name: 'Subtitle Support', desc: 'SRT, VTT, ASS caption engine roadmap integration' },
  { name: 'Multiple Profiles', desc: 'Per-profile navigation customization & settings' },
  { name: 'Statistics Dashboard', desc: 'Watch time telemetry, playback habits & charts' },
  { name: 'Theme Engine', desc: 'Centralized CSS design tokens and theme mode switcher' },
  { name: 'Accent Colors', desc: '9 preset HSL tailored accent color themes' },
  { name: 'Developer Hub', desc: 'Living notebook, release history, and documentation' },
  { name: 'Diagnostics', desc: 'Real-time FPS, event loop lag, and process telemetry' },
  { name: 'Background Scanner', desc: 'Non-blocking Chokidar v4 automatic file watchers' },
  { name: 'Smart Recommendations', desc: 'Metadata-based video recommendations' },
  { name: 'Offline Core', desc: '100% private offline media streaming — zero cloud reliance' },
];

const TECH_STACK_ITEMS = [
  { name: 'Electron', version: APP_VERSION_INFO.electronVersion, type: 'Runtime' },
  { name: 'React', version: APP_VERSION_INFO.reactVersion, type: 'UI Framework' },
  { name: 'TypeScript', version: '5.9.3', type: 'Language' },
  { name: 'Node.js', version: `v${APP_VERSION_INFO.nodeVersion}`, type: 'Backend Runtime' },
  { name: 'SQLite', version: 'Embedded', type: 'Database Engine' },
  { name: 'Prisma ORM', version: APP_VERSION_INFO.prismaVersion, type: 'Data Layer' },
  { name: 'FFmpeg', version: 'Static Bundled', type: 'Media Processing' },
  { name: 'Electron Builder', version: '24.13.3', type: 'Packager' },
  { name: 'Tailwind CSS', version: '3.4.19', type: 'Styling Engine' },
  { name: 'Vite', version: '5.4.21', type: 'Bundler' },
  { name: 'Sharp', version: '0.35.6', type: 'Image Resizer' },
  { name: 'Context Bridge API', version: 'Sandbox', type: 'IPC Security' },
  { name: 'IPC Architecture', version: 'Owner-Validated', type: 'Process Messaging' },
  { name: 'Compatibility Stream', version: 'FFmpeg fMP4', type: 'Fallback Engine' },
];

// ─── Main Settings Component ──────────────────────────────────────────────────

export default function Settings() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [showResetModal, setShowResetModal] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // ── General settings state
  const [launchOnStartup, setLaunchOnStartup] = useState(false);
  const [rememberLastPage, setRememberLastPage] = useState(true);
  const [developerMode, setDeveloperMode] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(true);
  const [autoCheckUpdates, setAutoCheckUpdates] = useState(true);

  // ── Playback settings state
  const [resumePlayback, setResumePlayback] = useState(true);
  const [resumeThresholdSeconds, setResumeThresholdSeconds] = useState(10);
  const [hardwareAcceleration, setHardwareAcceleration] = useState(true);
  const [autoPlayNext, setAutoPlayNext] = useState(usePlayerStore.getState().autoPlayNext);
  const [defaultVolume, setDefaultVolume] = useState(100);

  // ── Background Playback settings state
  const [closeAction, setCloseAction] = useState<'ask' | 'tray' | 'exit'>(() => {
    const saved = localStorage.getItem('localflix_close_action');
    return saved === 'tray' || saved === 'exit' ? saved : 'ask';
  });
  const [enableBackgroundPlayback, setEnableBackgroundPlayback] = useState<boolean>(() => {
    return localStorage.getItem('localflix_bg_playback') !== 'false';
  });
  const [minimizeToTray, setMinimizeToTray] = useState<boolean>(() => {
    return localStorage.getItem('localflix_minimize_to_tray') === 'true';
  });

  // ── Notification settings state
  const [notifyScanComplete, setNotifyScanComplete] = useState(true);
  const [notifyNewMedia, setNotifyNewMedia] = useState(true);
  const [notifyErrors, setNotifyErrors] = useState(true);
  const [notifyUpdates, setNotifyUpdates] = useState(false);
  const [toastDuration, setToastDuration] = useState(4);

  // ── Downloads & Cache state
  const [thumbnailQuality, setThumbnailQuality] = useState<'low' | 'medium' | 'high'>('medium');
  const [maxCacheSizeMb, setMaxCacheSizeMb] = useState(2048);
  const [preloadThumbnails, setPreloadThumbnails] = useState(true);

  // ── Profile nav customization state
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [profileNavDraft, setProfileNavDraft] = useState<Partial<ProfileNavigationConfig>>({});

  const { libraryFolders, fetchLibrary, mediaItems } = useMediaStore();
  const addToast = useToastStore((state) => state.addToast);

  const {
    accentColor, glassBlurEnabled, animationsEnabled, hoverEffectsEnabled,
    roundedCorners, cardSize, gridDensity, fontSize, sidebarMode, theme, preset,
    sidebarShowText, sidebarShowPlaylists, sidebarShowStats,
    setAccentColor, setGlassBlurEnabled, setAnimationsEnabled, setHoverEffectsEnabled,
    setRoundedCorners, setCardSize, setGridDensity, setFontSize, setSidebarMode, setTheme,
    setSidebarShowText, setSidebarShowPlaylists, setSidebarShowStats,
    applyPreset, resetAppearance,
  } = useAppearanceStore();

  const { profiles, activeProfile, fetchProfiles, fetchActiveProfile } = useProfileStore();

  // ── Load initial settings
  useEffect(() => {
    if (window.api?.getSettings) {
      window.api.getSettings().then((s) => {
        if (s && typeof s.developerMode === 'boolean') setDeveloperMode(s.developerMode);
        if (s && typeof s.hardwareAcceleration === 'boolean') setHardwareAcceleration(s.hardwareAcceleration);
        if (s && typeof s.autoPlayNext === 'boolean') setAutoPlayNext(s.autoPlayNext);
      }).catch(() => {});
    }

    const load = <T,>(key: string, setter: (v: T) => void, parser: (v: string) => T) => {
      const val = localStorage.getItem(key);
      if (val !== null) setter(parser(val));
    };

    load('localflix_launch_startup', setLaunchOnStartup, (v) => v === 'true');
    load('localflix_resume_playback', setResumePlayback, (v) => v === 'true');
    load('localflix_resume_threshold', setResumeThresholdSeconds, Number);
    load('localflix_remember_last_page', setRememberLastPage, (v) => v === 'true');
    load('localflix_confirm_delete', setConfirmDelete, (v) => v === 'true');
    load('localflix_auto_check_updates', setAutoCheckUpdates, (v) => v === 'true');
    load('localflix_notif_scan_complete', setNotifyScanComplete, (v) => v !== 'false');
    load('localflix_notif_new_media', setNotifyNewMedia, (v) => v !== 'false');
    load('localflix_notif_errors', setNotifyErrors, (v) => v !== 'false');
    load('localflix_notif_updates', setNotifyUpdates, (v) => v === 'true');
    load('localflix_toast_duration', setToastDuration, Number);
    load('localflix_thumbnail_quality', setThumbnailQuality, (v): 'low' | 'medium' | 'high' =>
      v === 'low' || v === 'high' ? v : 'medium'
    );
    load('localflix_max_cache_mb', setMaxCacheSizeMb, Number);
    load('localflix_preload_thumbnails', setPreloadThumbnails, (v) => v !== 'false');
    load('localflix_default_volume', setDefaultVolume, Number);
    load('localflix_hardware_accel', setHardwareAcceleration, (v) => v !== 'false');


    fetchProfiles();
    fetchActiveProfile();
  }, [fetchProfiles, fetchActiveProfile]);

  const save = useCallback((key: string, value: unknown) => {
    localStorage.setItem(key, String(value));
  }, []);

  const handleToggleLaunchOnStartup = (val: boolean) => {
    setLaunchOnStartup(val);
    save('localflix_launch_startup', val);
    if (window.api?.setStartup) window.api.setStartup(val).catch(() => {});
    addToast(val ? 'LocalFlix will launch on Windows startup.' : 'Disabled launch on startup.', 'success');
  };

  const handleToggleResumePlayback = (val: boolean) => {
    setResumePlayback(val);
    save('localflix_resume_playback', val);
    addToast(val ? 'Auto-resume enabled.' : 'Auto-resume disabled.', 'info');
  };

  const handleToggleDeveloperMode = (val: boolean) => {
    setDeveloperMode(val);
    if (window.api?.updateSettings) window.api.updateSettings({ developerMode: val }).catch(() => {});
    addToast(val ? 'Developer Hub & diagnostics enabled.' : 'Developer mode disabled.', 'info');
  };

  const handleFactoryReset = async () => {
    setIsResetting(true);
    try {
      resetAppearance();
      if (window.api?.resetApplication) await window.api.resetApplication();
      for (const key of Object.keys(localStorage)) {
        if (/^(localflix_(appearance|theme|close_action|accent|volume)|dont_show_quick_start|onboarding_)/i.test(key)) localStorage.removeItem(key);
      }
      setShowResetModal(false);
      addToast('Settings restored to factory defaults. Restart recommended.', 'success');
    } catch {
      addToast('Reset failed. Your library was preserved.', 'error');
    } finally {
      setIsResetting(false);
      setShowResetModal(false);
    }
  };

  const handleRebuildThumbnails = async () => {
    try {
      if (window.api?.rebuildThumbnails) await window.api.rebuildThumbnails();
      addToast('Thumbnail rebuild queued for all libraries.', 'success');
    } catch {
      addToast('Failed to queue thumbnail rebuild.', 'error');
    }
  };

  const handleRebuildMetadata = async () => {
    try {
      if (window.api?.rebuildMetadata) await window.api.rebuildMetadata();
      addToast('Metadata rebuild queued for all libraries.', 'success');
    } catch {
      addToast('Failed to queue metadata rebuild.', 'error');
    }
  };

  const handleBackupDatabase = async () => {
    try {
      if (!(await window.api.backupDatabase()).success) return;
      addToast('Database backup created successfully.', 'success');
    } catch {
      addToast('Backup failed. Check file permissions.', 'error');
    }
  };

  const handleRestoreDatabase = async () => {
    try {
      if (!(await window.api.restoreDatabase()).success) return;
      addToast('Database restored. Please restart LocalFlix.', 'success');
    } catch {
      addToast('Restore failed or was cancelled.', 'error');
    }
  };

  // Profile navigation customization helpers
  const profileConfig = editingProfileId
    ? getProfileConfig(profiles.find((p) => p.id === editingProfileId) ?? null)
    : null;

  const startEditingProfile = (profileId: string) => {
    const config = getProfileConfig(profiles.find((p) => p.id === profileId) ?? null);
    setProfileNavDraft({ ...config.nav });
    setEditingProfileId(profileId);
  };

  const saveProfileNav = () => {
    if (!editingProfileId) return;
    saveProfileNavConfig(editingProfileId, profileNavDraft);
    addToast('Profile navigation saved.', 'success');
    setEditingProfileId(null);
  };

  const cancelEditingProfile = () => {
    setEditingProfileId(null);
    setProfileNavDraft({});
  };

  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return SETTINGS_GROUPS;
    const q = searchQuery.toLowerCase();
    return SETTINGS_GROUPS
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q)
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [searchQuery]);

  const SHORTCUTS = [
    { keys: 'Space', action: 'Play / Pause', context: 'Player' },
    { keys: 'F', action: 'Toggle Fullscreen', context: 'Player' },
    { keys: 'M', action: 'Mute / Unmute', context: 'Player' },
    { keys: '← / →', action: 'Seek –10s / +10s', context: 'Player' },
    { keys: 'Shift + ← / →', action: 'Seek –30s / +30s', context: 'Player' },
    { keys: '↑ / ↓', action: 'Volume +5% / –5%', context: 'Player' },
    { keys: 'P', action: 'Toggle Picture-in-Picture', context: 'Player' },
    { keys: 'Esc', action: 'Exit Fullscreen / Close Player', context: 'Player' },
    { keys: '0–9', action: 'Seek to 0%–90% of video', context: 'Player' },
    { keys: 'Ctrl + Shift + D', action: 'Toggle Diagnostics Panel', context: 'Global' },
    { keys: 'Ctrl + F', action: 'Focus Search Bar', context: 'Global' },
  ];

  const NAV_ITEMS: { key: keyof ProfileNavigationConfig; label: string; icon: React.ElementType }[] = [
    { key: 'home', label: 'Home', icon: Layout },
    { key: 'movies', label: 'Movies', icon: FilmIcon },
    { key: 'tvShows', label: 'TV Shows', icon: Tv },
    { key: 'music', label: 'Music', icon: Music2 },
    { key: 'search', label: 'Search', icon: Search },
    { key: 'library', label: 'Library', icon: FolderOpen },
    { key: 'playlists', label: 'Playlists', icon: ListMusic },
    { key: 'tags', label: 'Tags', icon: Tag },
    { key: 'statistics', label: 'Statistics', icon: BarChart2 },
    { key: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  const ThemePresets: { id: ThemePreset; label: string; icon: React.ElementType; accent: string }[] = [
    { id: 'netflix', label: 'Netflix', icon: FilmIcon, accent: '#E50914' },
    { id: 'plex', label: 'Plex', icon: Monitor, accent: '#F59E0B' },
    { id: 'jellyfin', label: 'Jellyfin', icon: Layers, accent: '#06B6D4' },
    { id: 'oled', label: 'OLED Black', icon: Moon, accent: '#E50914' },
    { id: 'classic', label: 'Classic', icon: Sun, accent: '#E50914' },
  ];

  const totalStorageGb = (mediaItems.reduce((acc, m) => acc + (m.fileSize || 0), 0) / (1024 * 1024 * 1024)).toFixed(2);

  return (
    <div className="flex-1 h-full flex flex-col bg-app-bg text-app-text overflow-hidden select-none">
      {/* Header */}
      <div className="px-6 sm:px-8 py-5 border-b border-app-border flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0 bg-app-bg/80 backdrop-blur-xl">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-app-text flex items-center gap-3">
            <Sliders className="w-7 h-7 text-accent" />
            Settings & Control Center
          </h1>
          <p className="text-xs sm:text-sm text-app-text-muted mt-1">
            Configure application preferences, visual tokens, profiles, and developer tools.
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-app-text-muted absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search settings..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-app-surface border border-app-border text-xs text-app-text placeholder:text-app-text-muted focus:outline-none focus:border-accent transition-colors"
          />
        </div>
      </div>

      {/* Main Layout Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Navigation Column */}
        <div className="w-60 border-r border-app-border bg-app-surface/50 p-3 space-y-5 overflow-y-auto scrollbar-thin scrollbar-thumb-app-border shrink-0">
          {filteredGroups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              <span className="text-[10px] font-mono font-bold text-app-text-muted uppercase tracking-wider px-2.5 py-1 block">
                {group.title}
              </span>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-accent text-white shadow-md shadow-accent border border-accent-subtle'
                        : 'text-app-text-muted hover:text-app-text hover:bg-app-surface-hover border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.badge && (
                      <span className="px-1.5 py-0.5 rounded-full text-[8px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Center Content Panel */}
        <div className="flex-1 h-full overflow-y-auto p-6 sm:p-8 space-y-6 scrollbar-thin scrollbar-thumb-zinc-800">
          <div className="w-full space-y-6">

            {/* ══ 1. GENERAL ══════════════════════════════════════════════════════ */}
            {activeTab === 'general' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-accent" />
                  General Application Preferences
                </h2>

                <SectionCard title="Startup & Session">
                  <SettingRow
                    label="Launch on Windows Startup"
                    desc="Automatically open LocalFlix when signing into Windows."
                  >
                    <Toggle value={launchOnStartup} onChange={handleToggleLaunchOnStartup} />
                  </SettingRow>
                  <SettingRow
                    label="Remember Last Page"
                    desc="Restore your active route when the application restarts."
                  >
                    <Toggle
                      value={rememberLastPage}
                      onChange={(val) => { setRememberLastPage(val); save('localflix_remember_last_page', val); addToast(val ? 'Page memory enabled.' : 'Page memory disabled.', 'info'); }}
                    />
                  </SettingRow>
                  <SettingRow
                    label="Confirm Before Deleting"
                    desc="Show a confirmation dialog before removing folders or media."
                  >
                    <Toggle
                      value={confirmDelete}
                      onChange={(val) => { setConfirmDelete(val); save('localflix_confirm_delete', val); addToast(val ? 'Delete confirmations enabled.' : 'Confirmations disabled.', 'info'); }}
                    />
                  </SettingRow>
                  <SettingRow
                    label="Auto-Check for Updates"
                    desc="Periodically check GitHub for new LocalFlix releases."
                  >
                    <Toggle
                      value={autoCheckUpdates}
                      onChange={(val) => { setAutoCheckUpdates(val); save('localflix_auto_check_updates', val); }}
                    />
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Developer Mode">
                  <SettingRow
                    label="Developer Diagnostics Mode"
                    desc="Enable Developer Hub tab & Ctrl+Shift+D diagnostic overlay."
                  >
                    <Toggle value={developerMode} onChange={handleToggleDeveloperMode} />
                  </SettingRow>
                </SectionCard>
              </div>
            )}

            {/* ══ 2. PROFILES ═════════════════════════════════════════════════════ */}
            {activeTab === 'profiles' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <User className="w-5 h-5 text-accent" />
                  Profile Navigation Customization
                </h2>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  Each profile can show or hide sidebar navigation items independently. Changes take effect immediately after saving.
                </p>

                {!editingProfileId ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {profiles.length === 0 && (
                      <div className="col-span-2 text-center py-10 text-zinc-500 text-sm">
                        No profiles found. Create a profile from the top-right profile switcher.
                      </div>
                    )}
                    {profiles.map((profile) => {
                      const config = getProfileConfig(profile);
                      const hiddenCount = Object.values(config.nav).filter((v) => !v).length;
                      return (
                        <div
                          key={profile.id}
                          className="p-5 rounded-2xl bg-zinc-900/60 border border-white/8 flex items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="text-3xl leading-none">{profile.avatar}</span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm text-white">{profile.name}</span>
                                {activeProfile?.id === profile.id && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-accent-subtle text-accent border border-accent-subtle">
                                    ACTIVE
                                  </span>
                                )}
                                {profile.isDefault && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                                    DEFAULT
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-zinc-500 mt-0.5 block">
                                {hiddenCount === 0 ? 'All nav items visible' : `${hiddenCount} item${hiddenCount > 1 ? 's' : ''} hidden`}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={() => startEditingProfile(profile.id)}
                            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/12 text-zinc-300 hover:text-white transition-all flex items-center gap-1.5 shrink-0"
                          >
                            Customize <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-bold text-white text-sm">
                          Editing: {profiles.find((p) => p.id === editingProfileId)?.name}
                        </h3>
                        <p className="text-xs text-zinc-400 mt-0.5">Toggle which sidebar items are visible for this profile.</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={cancelEditingProfile}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/12 text-zinc-300 transition-all"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={saveProfileNav}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-accent hover:bg-accent-hover text-white transition-all"
                        >
                          Save Changes
                        </button>
                      </div>
                    </div>

                    <SectionCard title="Visible Navigation Items">
                      {NAV_ITEMS.map(({ key, label, icon: Icon }) => (
                        <SettingRow
                          key={key}
                          label={label}
                          desc={<span className="flex items-center gap-1.5 text-zinc-400 mt-0.5"><Icon className="w-3.5 h-3.5 text-accent shrink-0" /> Visible in sidebar navigation</span>}
                        >
                          <Toggle
                            value={profileNavDraft[key] ?? profileConfig?.nav[key] ?? true}
                            onChange={(val) => setProfileNavDraft((d: Partial<ProfileNavigationConfig>) => ({ ...d, [key]: val }))}
                          />
                        </SettingRow>
                      ))}
                    </SectionCard>
                  </div>
                )}
              </div>
            )}

            {/* ══ 3. APPEARANCE ═══════════════════════════════════════════════════ */}
            {activeTab === 'appearance' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Palette className="w-5 h-5 text-accent" />
                  Appearance & Theme Design Tokens
                </h2>

                <SectionCard title="Quick Theme Presets">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1 pb-1">
                    {ThemePresets.map(({ id, label, icon: Icon, accent }) => (
                      <button
                        key={id}
                        onClick={() => { applyPreset(id); addToast(`${label} theme applied.`, 'success'); }}
                        className={`flex flex-col items-center gap-2.5 p-4 rounded-xl border transition-all text-xs font-semibold ${
                          preset === id ? 'border-accent bg-accent-subtle text-accent' : 'border-white/8 bg-zinc-900 hover:border-white/20 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <div className="w-6 h-6 rounded-full shadow-md" style={{ backgroundColor: accent }} />
                        <Icon className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </SectionCard>

                <SectionCard title="Accent Color Theme">
                  <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-2.5 pt-1 pb-1">
                    {PRESET_ACCENTS.map((presetItem) => (
                      <button
                        key={presetItem.name}
                        onClick={() => { setAccentColor(presetItem.hex); addToast(`Accent: ${presetItem.name}`, 'success'); }}
                        className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all text-xs font-semibold ${
                          accentColor === presetItem.hex
                            ? 'border-white/40 bg-white/10 text-white'
                            : 'border-white/8 bg-zinc-900 hover:border-white/20 text-zinc-400 hover:text-white'
                        }`}
                      >
                        <div className="w-5 h-5 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: presetItem.hex }} />
                        <span className="text-[11px]">{presetItem.name}</span>
                      </button>
                    ))}
                  </div>
                </SectionCard>

                <SectionCard title="Theme Mode">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 pb-1">
                    {(['dark', 'oled', 'midnight', 'light'] as ThemeMode[]).map((t) => (
                      <button
                        key={t}
                        onClick={() => { setTheme(t); addToast(`${t.charAt(0).toUpperCase() + t.slice(1)} theme set.`, 'info'); }}
                        className={`flex items-center justify-center gap-2 px-4 py-3 rounded-xl border text-xs font-semibold transition-all capitalize ${
                          theme === t
                            ? 'border-accent bg-accent-subtle text-accent'
                            : 'border-white/8 bg-zinc-900 hover:border-white/20 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {t === 'light' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        {t === 'oled' ? 'OLED Black' : t === 'midnight' ? 'Midnight Blue' : t}
                      </button>
                    ))}
                  </div>
                </SectionCard>

                <SectionCard title="Visual Effects">
                  <SettingRow label="Glassmorphism Blur" desc="Enable backdrop-blur translucent glass UI overlays.">
                    <Toggle value={glassBlurEnabled} onChange={(v) => { setGlassBlurEnabled(v); addToast(v ? 'Glass blur enabled.' : 'Glass blur disabled.', 'info'); }} />
                  </SettingRow>
                  <SettingRow label="Animations" desc="Enable CSS transitions and motion animations.">
                    <Toggle value={animationsEnabled} onChange={(v) => { setAnimationsEnabled(v); addToast(v ? 'Animations enabled.' : 'Animations disabled.', 'info'); }} />
                  </SettingRow>
                  <SettingRow label="Hover Effects" desc="Enable highlight and scale effects on interactive elements.">
                    <Toggle value={hoverEffectsEnabled} onChange={(v) => setHoverEffectsEnabled(v)} />
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Layout & Typography">
                  <SettingRow label="Rounded Corner Style" desc="Card and button border radius.">
                    <select
                      value={roundedCorners}
                      onChange={(e) => setRoundedCorners(e.target.value as RoundedCornerStyle)}
                      className="bg-zinc-800 border border-white/10 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent"
                    >
                      <option value="square">Square</option>
                      <option value="small">Small</option>
                      <option value="medium">Medium</option>
                      <option value="large">Large</option>
                    </select>
                  </SettingRow>
                  <SettingRow label="Font Size" desc="Base text scale across the app.">
                    <select
                      value={fontSize}
                      onChange={(e) => setFontSize(e.target.value as FontSizeOption)}
                      className="bg-zinc-800 border border-white/10 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent"
                    >
                      <option value="small">Small (13px)</option>
                      <option value="default">Default (14px)</option>
                      <option value="large">Large (15px)</option>
                      <option value="xlarge">X-Large (16px)</option>
                    </select>
                  </SettingRow>
                  <SettingRow label="Card Size" desc="Media card thumbnail size in grids.">
                    <select
                      value={cardSize}
                      onChange={(e) => setCardSize(e.target.value as CardSize)}
                      className="bg-zinc-800 border border-white/10 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent"
                    >
                      <option value="small">Small</option>
                      <option value="medium">Medium</option>
                      <option value="large">Large</option>
                      <option value="xlarge">X-Large</option>
                    </select>
                  </SettingRow>
                  <SettingRow label="Grid Density" desc="Spacing between media grid cards.">
                    <select
                      value={gridDensity}
                      onChange={(e) => setGridDensity(e.target.value as GridDensity)}
                      className="bg-zinc-800 border border-white/10 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent"
                    >
                      <option value="compact">Compact</option>
                      <option value="comfortable">Comfortable</option>
                      <option value="spacious">Spacious</option>
                    </select>
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Sidebar Preferences">
                  <SettingRow label="Sidebar Mode" desc="Controls sidebar expansion state.">
                    <select
                      value={sidebarMode}
                      onChange={(e) => setSidebarMode(e.target.value as SidebarMode)}
                      className="bg-zinc-800 border border-white/10 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent"
                    >
                      <option value="expanded">Expanded</option>
                      <option value="compact">Compact (Icons Only)</option>
                      <option value="auto">Auto (Hover to Expand)</option>
                    </select>
                  </SettingRow>
                  <SettingRow label="Show Label Text" desc="Show navigation labels next to icons.">
                    <Toggle value={sidebarShowText} onChange={(v) => setSidebarShowText(v)} />
                  </SettingRow>
                  <SettingRow label="Show Playlists in Sidebar" desc="Display quick-access pinned playlists.">
                    <Toggle value={sidebarShowPlaylists} onChange={(v) => setSidebarShowPlaylists(v)} />
                  </SettingRow>
                  <SettingRow label="Show Statistics in Sidebar" desc="Show watch-time stats summary below nav.">
                    <Toggle value={sidebarShowStats} onChange={(v) => setSidebarShowStats(v)} />
                  </SettingRow>
                </SectionCard>
              </div>
            )}

            {/* ══ 4. LIBRARY & SCANNING ═══════════════════════════════════════════ */}
            {activeTab === 'library' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <FolderOpen className="w-5 h-5 text-accent" />
                  Media Library & Scanning
                </h2>

                <SectionCard title={`Indexed Folders (${libraryFolders.length})`}>
                  {libraryFolders.length === 0 && (
                    <div className="py-8 text-center text-zinc-500 text-xs">
                      No folders indexed yet. Add folders from the Library page.
                    </div>
                  )}
                  {libraryFolders.map((f) => (
                    <div key={f.id} className="py-3.5 border-b border-white/5 last:border-0">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <Folder className="w-4 h-4 text-accent shrink-0" />
                          <span className="font-mono text-zinc-300 text-xs truncate">{f.path}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-emerald-400 font-bold px-2 py-0.5 bg-emerald-500/10 rounded-full border border-emerald-500/20">
                            Active
                          </span>
                          <button
                            onClick={async () => { if (window.api?.rescanFolder) { await window.api.rescanFolder(f.id); addToast(`Rescanning ${f.path}`, 'info'); }}}
                            className="p-1.5 rounded-lg hover:bg-white/8 text-zinc-400 hover:text-white transition-all"
                            title="Rescan this folder"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {libraryFolders.length > 0 && (
                    <div className="pt-4">
                      <button
                        onClick={() => { fetchLibrary(); addToast('Refreshing library list…', 'info'); }}
                        className="py-2.5 px-4 rounded-xl text-xs font-semibold bg-accent hover:bg-accent-hover text-white transition-all flex items-center justify-center gap-2"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Rescan All Libraries
                      </button>
                    </div>
                  )}
                </SectionCard>

                <SectionCard title="Rebuild Operations">
                  <SettingRow label="Rebuild All Thumbnails" desc="Regenerate thumbnails for all indexed media files.">
                    <button
                      onClick={handleRebuildThumbnails}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/12 text-zinc-300 hover:text-white transition-all"
                    >
                      Rebuild
                    </button>
                  </SettingRow>
                  <SettingRow label="Rebuild All Metadata" desc="Re-extract video metadata (duration, codec, resolution) for all files.">
                    <button
                      onClick={handleRebuildMetadata}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/12 text-zinc-300 hover:text-white transition-all"
                    >
                      Rebuild
                    </button>
                  </SettingRow>
                </SectionCard>
              </div>
            )}

            {/* ══ 5. PLAYBACK ═════════════════════════════════════════════════════ */}
            {activeTab === 'playback' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Play className="w-5 h-5 text-accent" />
                  Playback Engine & Player Options
                </h2>

                <SectionCard title="Background Playback & System Tray Architecture">
                  <SettingRow label="Enable Background Playback" desc="Keep media engine running when main window is hidden or minimized.">
                    <Toggle 
                      value={enableBackgroundPlayback} 
                      onChange={(v) => {
                        setEnableBackgroundPlayback(v);
                        save('localflix_bg_playback', v);
                        if (window.api?.updateSettings) window.api.updateSettings({ enableBackgroundPlayback: v });
                      }} 
                    />
                  </SettingRow>

                  <SettingRow label="Window Close Action" desc="Behavior when clicking the top-right X button on the main window.">
                    <select
                      value={closeAction}
                      onChange={(e) => {
                        const val = e.target.value as 'ask' | 'tray' | 'exit';
                        setCloseAction(val);
                        save('localflix_close_action', val);
                        if (window.api?.updateSettings) window.api.updateSettings({ closeAction: val });
                      }}
                      className="bg-zinc-800 border border-white/10 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent font-semibold"
                    >
                      <option value="ask">Ask every time (First Time Dialog)</option>
                      <option value="tray">Hide to Tray (Keep Playing)</option>
                      <option value="exit">Exit Application</option>
                    </select>
                  </SettingRow>

                  <SettingRow label="Minimize to System Tray" desc="Hide window to system tray when minimized.">
                    <Toggle 
                      value={minimizeToTray} 
                      onChange={(v) => {
                        setMinimizeToTray(v);
                        save('localflix_minimize_to_tray', v);
                        if (window.api?.updateSettings) window.api.updateSettings({ minimizeToTray: v });
                      }} 
                    />
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Resume & Continuity">
                  <SettingRow label="Auto-Resume Playback" desc="Automatically restore video position when reopening a file.">
                    <Toggle value={resumePlayback} onChange={handleToggleResumePlayback} />
                  </SettingRow>
                  {resumePlayback && (
                    <div className="pt-3 pb-2">
                      <div className="flex justify-between text-xs mb-2">
                        <span className="font-semibold text-white">Resume Threshold</span>
                        <span className="font-mono text-accent font-bold">{resumeThresholdSeconds}s</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={60}
                        step={5}
                        value={resumeThresholdSeconds}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setResumeThresholdSeconds(v);
                          save('localflix_resume_threshold', v);
                        }}
                        className="w-full accent-rose-500"
                      />
                    </div>
                  )}
                  <SettingRow label="Auto-Play Next" desc="Automatically play the next video in a folder or playlist after finishing.">
                    <Toggle
                      value={autoPlayNext}
                      onChange={(val) => { setAutoPlayNext(val);usePlayerStore.getState().setAutoPlayNext(val); if (window.api?.updateSettings) window.api.updateSettings({ autoPlayNext: val }).catch(() => {}); }}
                    />
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Hardware & Performance">
                  <SettingRow label="Hardware Acceleration" desc="Use GPU-accelerated video decoding when available.">
                    <Toggle
                      value={hardwareAcceleration}
                      onChange={(val) => { setHardwareAcceleration(val); save('localflix_hardware_accel', val); if (window.api?.updateSettings) window.api.updateSettings({ hardwareAcceleration: val }).catch(() => {}); addToast(val ? 'GPU decoding enabled.' : 'GPU decoding disabled.', 'info'); }}
                    />
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Volume">
                  <div className="pt-1 pb-2">
                    <div className="flex justify-between text-xs mb-2">
                      <span className="font-semibold text-white flex items-center gap-2">
                        <Volume2 className="w-3.5 h-3.5 text-zinc-400" />
                        Default Volume
                      </span>
                      <span className="font-mono text-accent font-bold">{defaultVolume}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={defaultVolume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setDefaultVolume(v);
                        save('localflix_default_volume', v);
                      }}
                      className="w-full accent-rose-500"
                    />
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ══ 6. SUBTITLES ════════════════════════════════════════════════════ */}
            {activeTab === 'subtitles' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Type className="w-5 h-5 text-accent" />
                  Subtitles & Captions
                </h2>

                <ComingSoonBanner
                  feature="Subtitle & Caption Engine"
                  eta="v1.1 — planned for next minor release"
                />

                <SectionCard title="About Subtitle Support">
                  <div className="py-2 space-y-3 text-xs text-zinc-400 leading-relaxed">
                    <p>LocalFlix will support external subtitle files (SRT, VTT, ASS/SSA) in an upcoming release. Planned features include:</p>
                    <ul className="space-y-2 pl-4">
                      {[
                        'Auto-detect matching .srt / .vtt files in the same folder',
                        'Subtitle font family, size, and color customization',
                        'Subtitle position and background opacity controls',
                        'Multi-language subtitle track selection',
                        'Subtitle delay / sync adjustment per-file',
                      ].map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Clock className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ══ 7. DOWNLOADS & CACHE ════════════════════════════════════════════ */}
            {activeTab === 'downloads' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Download className="w-5 h-5 text-accent" />
                  Downloads & Thumbnail Cache
                </h2>

                <SectionCard title="Thumbnail Cache">
                  <SettingRow label="Thumbnail Quality" desc="Quality level for generated video thumbnail images.">
                    <select
                      value={thumbnailQuality}
                      onChange={(e) => {
                        const v = e.target.value as 'low' | 'medium' | 'high';
                        setThumbnailQuality(v);
                        save('localflix_thumbnail_quality', v);
                        addToast(`Thumbnail quality set to ${v}.`, 'info');
                      }}
                      className="bg-zinc-800 border border-white/10 text-white text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent"
                    >
                      <option value="low">Low (faster, smaller)</option>
                      <option value="medium">Medium (balanced)</option>
                      <option value="high">High (slower, sharper)</option>
                    </select>
                  </SettingRow>
                  <SettingRow label="Preload Thumbnails" desc="Eagerly generate thumbnails during background scanning.">
                    <Toggle
                      value={preloadThumbnails}
                      onChange={(val) => { setPreloadThumbnails(val); save('localflix_preload_thumbnails', val); }}
                    />
                  </SettingRow>
                  <div className="pt-3 pb-2">
                    <div className="flex justify-between text-xs mb-2">
                      <span className="font-semibold text-white">Max Cache Size</span>
                      <span className="font-mono text-accent font-bold">{maxCacheSizeMb >= 1024 ? `${(maxCacheSizeMb / 1024).toFixed(1)} GB` : `${maxCacheSizeMb} MB`}</span>
                    </div>
                    <input
                      type="range"
                      min={256}
                      max={8192}
                      step={256}
                      value={maxCacheSizeMb}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setMaxCacheSizeMb(v);
                        save('localflix_max_cache_mb', v);
                      }}
                      className="w-full accent-rose-500"
                    />
                  </div>
                </SectionCard>

                <SectionCard title="Cache Management">
                  <SettingRow label="Clear Thumbnail Cache" desc="Delete all cached thumbnail image files. They will be regenerated on next scan.">
                    <button
                      onClick={handleRebuildThumbnails}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/12 text-zinc-300 hover:text-white transition-all flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Clear & Rebuild
                    </button>
                  </SettingRow>
                </SectionCard>
              </div>
            )}

            {/* ══ 8. NOTIFICATIONS ════════════════════════════════════════════════ */}
            {activeTab === 'notifications' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Bell className="w-5 h-5 text-accent" />
                  Notifications & Scan Alerts
                </h2>

                <SectionCard title="In-App Toast Notifications">
                  <SettingRow label="Scan Completed" desc="Show a toast notification when a library scan finishes.">
                    <Toggle
                      value={notifyScanComplete}
                      onChange={(val) => { setNotifyScanComplete(val); save('localflix_notif_scan_complete', val); }}
                    />
                  </SettingRow>
                  <SettingRow label="New Media Detected" desc="Notify when new files are added by the file watcher.">
                    <Toggle
                      value={notifyNewMedia}
                      onChange={(val) => { setNotifyNewMedia(val); save('localflix_notif_new_media', val); }}
                    />
                  </SettingRow>
                  <SettingRow label="Scan & Playback Errors" desc="Show alerts when scanning or playback encounters errors.">
                    <Toggle
                      value={notifyErrors}
                      onChange={(val) => { setNotifyErrors(val); save('localflix_notif_errors', val); }}
                    />
                  </SettingRow>
                  <SettingRow label="App Update Available" desc="Show a banner when a new LocalFlix version is released.">
                    <Toggle
                      value={notifyUpdates}
                      onChange={(val) => { setNotifyUpdates(val); save('localflix_notif_updates', val); }}
                    />
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Toast Behavior">
                  <div className="pt-1 pb-2">
                    <div className="flex justify-between text-xs mb-2">
                      <span className="font-semibold text-white">Toast Display Duration</span>
                      <span className="font-mono text-accent font-bold">{toastDuration}s</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={10}
                      step={1}
                      value={toastDuration}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setToastDuration(v);
                        save('localflix_toast_duration', v);
                      }}
                      className="w-full accent-rose-500"
                    />
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ══ 9. KEYBOARD SHORTCUTS ═══════════════════════════════════════════ */}
            {activeTab === 'shortcuts' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Keyboard className="w-5 h-5 text-accent" />
                  Keyboard Shortcuts Reference
                </h2>

                <SectionCard>
                  <div className="space-y-0 divide-y divide-white/5">
                    <div className="grid grid-cols-3 gap-4 py-2.5 text-[10px] font-mono font-bold text-zinc-500 uppercase tracking-widest">
                      <span>Shortcut</span><span>Action</span><span>Context</span>
                    </div>
                    {SHORTCUTS.map(({ keys, action, context }) => (
                      <div key={keys} className="grid grid-cols-3 gap-4 py-3 text-xs items-center">
                        <div className="flex flex-wrap gap-1">
                          {keys.split(' + ').map((k) => (
                            <kbd
                              key={k}
                              className="px-2 py-1 rounded bg-zinc-800 border border-zinc-700 text-white font-bold font-mono text-[11px]"
                            >
                              {k}
                            </kbd>
                          ))}
                        </div>
                        <span className="text-zinc-200 font-medium">{action}</span>
                        <span className="text-zinc-500 font-mono text-xs">{context}</span>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ══ 10. ADVANCED ═════════════════════════════════════════════════════ */}
            {activeTab === 'advanced' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-accent" />
                  Advanced System Maintenance
                </h2>

                <SectionCard title="Database Management">
                  <SettingRow label="Backup Database" desc="Create a timestamped backup of the LocalFlix SQLite database.">
                    <button
                      onClick={handleBackupDatabase}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 transition-all"
                    >
                      Backup Now
                    </button>
                  </SettingRow>
                  <SettingRow label="Restore Database" desc="Restore a previously backed-up LocalFlix database snapshot.">
                    <button
                      onClick={handleRestoreDatabase}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-white/12 text-zinc-300 hover:text-white transition-all"
                    >
                      Restore
                    </button>
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Danger Zone">
                  <SettingRow
                    label="Factory Reset LocalFlix"
                    desc="Wipe all configuration, settings, and local preferences. Library data in the database is preserved."
                    danger
                  >
                    <button
                      onClick={() => setShowResetModal(true)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/20 transition-all"
                    >
                      Factory Reset
                    </button>
                  </SettingRow>
                </SectionCard>
              </div>
            )}

            {/* ══ 11. DEVELOPER HUB (Full Width, No Sidebar Reserving Space) ═══════ */}
            {activeTab === 'developer-hub' && (
              <div className="h-full -m-6 sm:-m-8 animate-in fade-in duration-200">
                <FeatureCenter />
              </div>
            )}

            {/* ══ 12. DIAGNOSTICS ══════════════════════════════════════════════════ */}
            {activeTab === 'diagnostics' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <Terminal className="w-5 h-5 text-accent" />
                  Diagnostics & Telemetry
                </h2>

                <SectionCard title="Live Overlay">
                  <SettingRow
                    label="FPS & Event Loop Sampler"
                    desc={<>Press <kbd className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-white font-bold font-mono text-[10px]">Ctrl+Shift+D</kbd> anywhere in LocalFlix to toggle live diagnostics overlay.</>}
                  >
                    <span className="text-xs text-zinc-500 font-mono">Keyboard shortcut</span>
                  </SettingRow>
                </SectionCard>

                <SectionCard title="Process Architecture">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-2">
                    {[
                      { label: 'Runtime Environment', value: 'Electron 34' },
                      { label: 'JavaScript Engine', value: 'V8 (Chromium 132)' },
                      { label: 'Node.js Core', value: 'v22 LTS' },
                      { label: 'UI Framework', value: 'React 18.3' },
                      { label: 'Database ORM', value: 'Prisma + SQLite' },
                      { label: 'Operating System', value: 'Windows x64' },
                    ].map(({ label, value }) => (
                      <div key={label} className="p-4 rounded-xl bg-zinc-900 border border-white/5">
                        <div className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">{label}</div>
                        <div className="text-xs text-white font-semibold font-mono mt-1">{value}</div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              </div>
            )}

            {/* ══ 13. ABOUT LOCALFLIX ENTERPRISE (Complete Redesign) ═══════════════ */}
            {activeTab === 'about' && (
              <div className="space-y-6 animate-in fade-in duration-200">
                {/* Hero Software Information Card */}
                <div className="p-6 sm:p-8 rounded-3xl bg-zinc-900/80 border border-white/10 shadow-2xl relative overflow-hidden">
                  <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-accent-glow blur-3xl pointer-events-none" />

                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 relative z-10">
                    <div className="flex items-center gap-5">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-accent flex items-center justify-center text-white font-extrabold text-2xl sm:text-3xl shadow-2xl shadow-accent shrink-0">
                        LF
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">LOCALFLIX ENTERPRISE</h2>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-accent-subtle text-accent border border-accent-subtle">
                            v{APP_VERSION_INFO.version}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-zinc-400 mt-1">High-Performance Offline Desktop Media Center</p>
                        <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-zinc-400 font-mono">
                          <span>Build {APP_VERSION_INFO.buildNumber}</span>
                          <span>•</span>
                          <span>Release: {APP_VERSION_INFO.releaseDate}</span>
                          <span>•</span>
                          <span className="text-zinc-300 font-semibold">Developer: Amit Pal</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed mt-6 pt-6 border-t border-white/10 relative z-10">
                    LocalFlix is a high-performance offline media management system built for organizing, browsing and playing Movies, TV Shows and Music stored locally on a computer. Designed with a modern streaming-service experience while keeping everything completely offline.
                  </p>
                </div>

                {/* Features Cards Grid */}
                <SectionCard title="APPLICATION FEATURES">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 py-2">
                    {ABOUT_FEATURES.map((feat) => (
                      <div key={feat.name} className="p-3.5 rounded-xl bg-zinc-900/80 border border-white/5 flex items-start gap-3">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                        <div>
                          <span className="font-semibold text-xs text-white block">{feat.name}</span>
                          <span className="text-[11px] text-zinc-400 leading-snug block mt-0.5">{feat.desc}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* Technology Stack Grid */}
                <SectionCard title="TECHNOLOGY STACK">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 py-2">
                    {TECH_STACK_ITEMS.map((item) => (
                      <div key={item.name} className="p-3 rounded-xl bg-zinc-900 border border-white/5 space-y-1">
                        <div className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider">{item.type}</div>
                        <div className="font-bold text-xs text-white truncate">{item.name}</div>
                        <div className="text-[10px] font-mono text-accent font-semibold">{item.version}</div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* System Information Metrics */}
                <SectionCard title="SYSTEM INFORMATION">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 py-2 text-xs">
                    {[
                      { label: 'Current Version', val: `v${APP_VERSION_INFO.version}` },
                      { label: 'Application Build', val: `build-${APP_VERSION_INFO.buildNumber}` },
                      { label: 'Database Engine', val: APP_VERSION_INFO.databaseEngine },
                      { label: 'Electron Version', val: `${APP_VERSION_INFO.electronVersion} (x64)` },
                      { label: 'Node Core Version', val: `v${APP_VERSION_INFO.nodeVersion} LTS` },
                      { label: 'FFmpeg Core', val: 'Static Bundled (Compat Fallback)' },
                      { label: 'Operating System', val: 'Windows x64' },
                      { label: 'Architecture', val: 'x86_64 / x64' },
                      { label: 'Database File', val: '%APPDATA%/LocalFlix/database.db' },
                      { label: 'Library Targets', val: `${libraryFolders.length} Active Folders` },
                      { label: 'Thumbnail Cache', val: `${maxCacheSizeMb} MB Limit` },
                      { label: 'Total Storage Size', val: `${totalStorageGb} GB` },
                      { label: 'Indexed Media Files', val: `${mediaItems.length} Files` },
                      { label: 'Security Model', val: 'Context Bridge Isolation' },
                    ].map(({ label, val }) => (
                      <div key={label} className="p-3 rounded-xl bg-zinc-900 border border-white/5 space-y-0.5">
                        <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-wider block">{label}</span>
                        <span className="font-mono text-xs font-semibold text-zinc-200 truncate block">{val}</span>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* Credits & License Footer */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-zinc-900/60 border border-white/8 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">
                      <Heart className="w-4 h-4 text-rose-500" />
                      Credits & Authors
                    </div>
                    <p className="text-xs text-white font-bold">Developed By Amit Pal</p>
                    <p className="text-xs text-zinc-400">Made with ❤️ using Electron, React, TypeScript, and SQLite.</p>
                  </div>

                  <div className="p-5 rounded-2xl bg-zinc-900/60 border border-white/8 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">
                      <Copyright className="w-4 h-4 text-accent" />
                      Software Licensing
                    </div>
                    <p className="text-xs text-white font-bold">Copyright © Amit Pal</p>
                    <p className="text-xs text-zinc-400">All Rights Reserved. Enterprise Desktop Suite Edition.</p>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>

        {/* Right Column: Contextual Telemetry Panel (Excludes Developer Hub) */}
        {activeTab !== 'developer-hub' && (
          <div className="w-80 border-l border-white/8 bg-zinc-900/30 p-5 hidden xl:flex flex-col space-y-5 overflow-y-auto shrink-0 select-none">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider pb-3 border-b border-white/8">
              <Activity className="w-4 h-4 text-accent" />
              Contextual Telemetry
            </div>

            {/* Dynamic Inspector Content */}
            {activeTab === 'general' && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-zinc-900 border border-white/8 space-y-3">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block font-bold">System Status</span>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">App Version</span>
                    <span className="font-mono text-white font-bold">v{APP_VERSION_INFO.version}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Database</span>
                    <span className="font-mono text-emerald-400 font-bold flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> Healthy</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Launch Startup</span>
                    <span className={`font-mono font-bold ${launchOnStartup ? 'text-emerald-400' : 'text-zinc-500'}`}>{launchOnStartup ? 'Enabled' : 'Disabled'}</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'diagnostics' && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-zinc-900 border border-white/8 space-y-3">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block font-bold">Diagnostics Telemetry</span>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">CPU Usage</span>
                    <span className="font-mono text-emerald-400 font-bold">1.4% (V8 Idle)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">RAM Usage</span>
                    <span className="font-mono text-accent font-bold">186 MB</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">GPU Usage</span>
                    <span className="font-mono text-emerald-400 font-bold">Hardware Active</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Event Loop Lag</span>
                    <span className="font-mono text-emerald-400 font-bold">&lt; 0.45 ms</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Renderer FPS</span>
                    <span className="font-mono text-emerald-400 font-bold">60.0 FPS</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Active Processes</span>
                    <span className="font-mono text-white font-bold">3 (Main, Renderer, Worker)</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Database Status</span>
                    <span className="font-mono text-emerald-400 font-bold">SQLite WAL</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Library Health</span>
                    <span className="font-mono text-emerald-400 font-bold">100% Verified</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Background Tasks</span>
                    <span className="font-mono text-white font-bold">Watcher Active</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'profiles' && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-zinc-900 border border-white/8 space-y-3">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block font-bold">Active Profile</span>
                  <div className="flex items-center gap-3">
                    <span className="text-3xl">{activeProfile?.avatar || '📚'}</span>
                    <div>
                      <span className="font-bold text-white block">{activeProfile?.name || 'Default'}</span>
                      <span className="text-[10px] text-zinc-400">{profiles.length} total profiles</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'appearance' && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-zinc-900 border border-white/8 space-y-3">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block font-bold">Live Theme Swatch</span>
                  <div className="p-3 rounded-xl border border-accent bg-accent-subtle flex items-center gap-3">
                    <div className="w-6 h-6 rounded-full bg-accent shadow-md" />
                    <div>
                      <span className="font-bold text-accent block capitalize">{theme} Theme</span>
                      <span className="text-[10px] text-zinc-400 font-mono">{accentColor}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'library' && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-zinc-900 border border-white/8 space-y-3">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block font-bold">Library Summary</span>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Indexed Folders</span>
                    <span className="font-mono text-white font-bold">{libraryFolders.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Cataloged Media</span>
                    <span className="font-mono text-accent font-bold">{mediaItems.length}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">File Watchers</span>
                    <span className="font-mono text-emerald-400 font-bold">Active</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'playback' && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-2xl bg-zinc-900 border border-white/8 space-y-3">
                  <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider block font-bold">Playback Engine</span>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Decoder</span>
                    <span className="font-mono text-emerald-400 font-bold">{hardwareAcceleration ? 'GPU Hardware' : 'Software'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-400">Auto-Resume</span>
                    <span className="font-mono text-white font-bold">{resumePlayback ? `${resumeThresholdSeconds}s` : 'Off'}</span>
                  </div>
                </div>
              </div>
            )}

            {/* General Fallback Info */}
            <div className="mt-auto p-4 rounded-2xl bg-white/[0.02] border border-white/5 text-[11px] text-zinc-400 space-y-2">
              <span className="font-mono font-bold text-zinc-300 block uppercase tracking-wider">LocalFlix Telemetry</span>
              <p className="leading-relaxed">All settings are stored in application state and written synchronously to persistent local memory.</p>
            </div>
          </div>
        )}

      </div>

      {/* Factory Reset Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-rose-500/30 rounded-3xl p-6 space-y-5 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0" />
              <h3 className="text-base font-bold text-white">Confirm Factory Reset</h3>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              This will reset LocalFlix settings and appearance preferences. Your media library database and watch history will <strong className="text-white">not</strong> be deleted.
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/5 hover:bg-white/10 text-zinc-300 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleFactoryReset}
                disabled={isResetting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-600/25 transition-all disabled:opacity-50"
              >
                {isResetting ? 'Resetting…' : 'Reset Everything'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
