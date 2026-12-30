import { StudyPlaylistControls } from '../components/StudyPlaylistControls';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Home, FolderOpen, Settings, Play, List, Search, BarChart2, Tag,
  ChevronUp, ChevronDown, Check, Plus, GripVertical, Pin, Heart, Trash2,
  Copy, Edit2, Download, Upload, Music as MusicIcon, Film, Tv, GraduationCap,
  Sparkles, Menu, LibraryBig, type LucideIcon
} from 'lucide-react';
import { useProfileStore, UserProfile } from '../stores/useProfileStore';
import { useProfileConfig } from '../hooks/useProfileConfig';
import { useMediaStore, Playlist, mapDbVideoToMediaItem } from '../stores/useMediaStore';
import { useToastStore } from '../stores/useToastStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useAppearanceStore } from '../stores/useAppearanceStore';
import {
  getSidebarWidthPx,
  SIDEBAR_AUTO_COLLAPSE_BREAKPOINT,
  resolveEffectiveCollapsed,
  useSidebarStore,
} from '../stores/useSidebarStore';
import ProfileManagementModal from './profile/ProfileManagementModal';
import ContextMenu, { ContextMenuItem } from './ContextMenu';
import SidebarTooltip from './common/SidebarTooltip';
import QuickPlaylistsPanel, { orderSidebarPlaylists } from './common/QuickPlaylistsPanel';
import { PlaylistCoverCollage } from '../pages/Playlists';
import { formatPlaylistSubtitle } from '../utils/mediaUtils';

interface NavEntry {
  key: string;
  to: string;
  label: string;
  Icon: LucideIcon;
  dataTour?: string;
  visible: boolean;
}

export default function Sidebar() {
  const { profiles, activeProfile, fetchProfiles, fetchActiveProfile, setActiveProfile } = useProfileStore();
  const {
    playlists,
    fetchPlaylists,
    selectedPlaylistId,
    setSelectedPlaylistId,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    duplicatePlaylist,
    togglePlaylistPin,
    togglePlaylistFavorite,
    exportPlaylist
  } = useMediaStore();

  const { sidebarMode, sidebarShowText, sidebarShowPlaylists, sidebarShowStats, setSidebarMode } = useAppearanceStore();
  const isSidebarCollapsed = useSidebarStore((state) => state.isSidebarCollapsed);
  const setSidebarCollapsed = useSidebarStore((state) => state.setSidebarCollapsed);

  const playVideo = usePlayerStore((state) => state.playVideo);
  const currentVideo = usePlayerStore((state) => state.currentVideo);
  const setPlayerMode = usePlayerStore((state) => state.setPlayerMode);
  const addToast = useToastStore((state) => state.addToast);
  const navigate = useNavigate();
  const location = useLocation();

  const [isNarrowWindow, setIsNarrowWindow] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth <= SIDEBAR_AUTO_COLLAPSE_BREAKPOINT;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleResize = () => {
      setIsNarrowWindow(window.innerWidth <= SIDEBAR_AUTO_COLLAPSE_BREAKPOINT);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [showDropdown, setShowDropdown] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isQuickPlaylistsOpen, setIsQuickPlaylistsOpen] = useState(false);
  const [quickPlaylistSearch, setQuickPlaylistSearch] = useState('');
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileTriggerRef = useRef<HTMLDivElement>(null);
  const quickPlaylistsTriggerRef = useRef<HTMLButtonElement>(null);

  // Collapsible My Playlists section state
  const [isPlaylistsExpanded, setIsPlaylistsExpanded] = useState<boolean>(() => {
    return typeof localStorage !== 'undefined' ? localStorage.getItem('my-playlists-expanded') !== 'false' : true;
  });

  // Drag & drop index state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Context menu state
  const [playlistContextMenu, setPlaylistContextMenu] = useState<{ x: number; y: number; playlist: Playlist } | null>(null);

  // Create & Rename modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [smartType, setSmartType] = useState('regular');

  const [showRenameModal, setShowRenameModal] = useState<string | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameDesc, setRenameDesc] = useState('');

  // Target playlist for custom cover file upload
  const [coverTargetPlaylistId, setCoverTargetPlaylistId] = useState<string | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchActiveProfile();
    fetchProfiles();
    fetchPlaylists();
  }, [fetchActiveProfile, fetchProfiles, fetchPlaylists]);

  useEffect(() => {
    if (!showDropdown) return undefined;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(target) &&
        !(profileTriggerRef.current && profileTriggerRef.current.contains(target))
      ) {
        setShowDropdown(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDropdown(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [showDropdown]);

  const handleToggleExpand = () => {
    const next = !isPlaylistsExpanded;
    setIsPlaylistsExpanded(next);
    localStorage.setItem('my-playlists-expanded', String(next));
  };

  const handleSelectProfile = async (p: UserProfile) => {
    await setActiveProfile(p.id);
    setShowDropdown(false);
  };

  const profileConfig = useProfileConfig(activeProfile);
  const isStudyProfile = profileConfig.branding.type === 'education';
  const isKidsProfile = profileConfig.branding.type === 'kids';

  // Effective visual collapse combines persistent global toggle, temporary narrow viewport, and legacy compact mode.
  // Temporary narrow resizing never overwrites the persisted global preference.
  const isCollapsed = resolveEffectiveCollapsed(
    isSidebarCollapsed,
    isNarrowWindow,
    sidebarMode === 'compact'
  );
  const showLabels = !isCollapsed && sidebarShowText;

  // Close Quick Playlists and clear transient search whenever sidebar expands, profile changes, or route changes.
  useEffect(() => {
    if (!isCollapsed) {
      setIsQuickPlaylistsOpen(false);
      setQuickPlaylistSearch('');
    }
  }, [isCollapsed]);

  useEffect(() => {
    setIsQuickPlaylistsOpen(false);
    setQuickPlaylistSearch('');
    setPlaylistContextMenu(null);
  }, [activeProfile?.id]);

  useEffect(() => {
    setIsQuickPlaylistsOpen(false);
    setPlaylistContextMenu(null);
  }, [location.pathname]);

  const sidebarRef = useRef<HTMLElement>(null);
  const previousLeft = useRef<number | null>(null);
  const motion = useRef<Animation[]>([]);

  // Commit the grid's final width once, then animate only the visual offset.
  React.useLayoutEffect(() => {
    const sidebar = sidebarRef.current;
    const main = sidebar?.nextElementSibling;
    if (!sidebar || !(main instanceof HTMLElement) || main.tagName !== 'MAIN') return;

    motion.current.forEach(animation => animation.cancel());
    motion.current = [];
    const previous = previousLeft.current;
    previousLeft.current = null;
    if (previous === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
        sidebar.closest('[data-animations="false"]')) return;

    const delta = previous - main.getBoundingClientRect().left;
    if (Math.abs(delta) < 1) return;
    const timing = { duration: 155, easing: 'cubic-bezier(0.2, 0, 0.2, 1)' };
    motion.current.push(main.animate([
      { translate: `${delta}px 0` }, { translate: '0px 0' }
    ], timing));
    if (delta < 0) {
      motion.current.push(sidebar.animate([
        { clipPath: `inset(0 ${-delta}px 0 0)` }, { clipPath: 'inset(0 0 0 0)' }
      ], timing));
    }
  }, [isCollapsed]);

  React.useLayoutEffect(() => () => {
    motion.current.forEach(animation => animation.cancel());
  }, []);

  const handleToggleSidebar = () => {
    if (!isNarrowWindow) {
      previousLeft.current = sidebarRef.current?.nextElementSibling?.getBoundingClientRect().left ?? null;
    }
    const nextCollapsed = !isCollapsed;
    setSidebarCollapsed(nextCollapsed);
    if (!nextCollapsed && sidebarMode === 'compact') {
      setSidebarMode('expanded');
    }
  };

  // Single config-driven navigation list preserving all profile items and ordering.
  const navItems: NavEntry[] = useMemo(
    () => [
      { key: 'home', to: '/home', label: 'Home', Icon: Home, dataTour: 'sidebar-home', visible: Boolean(profileConfig.nav.home) },
      { key: 'movies', to: '/movies', label: profileConfig.labels.movies, Icon: Film, dataTour: 'sidebar-movies', visible: Boolean(profileConfig.nav.movies) },
      { key: 'tv', to: '/tv', label: profileConfig.labels.tvShows, Icon: Tv, dataTour: 'sidebar-tv', visible: Boolean(profileConfig.nav.tvShows) },
      { key: 'music', to: '/music', label: profileConfig.labels.music, Icon: MusicIcon, dataTour: 'sidebar-music', visible: Boolean(profileConfig.nav.music) },
      { key: 'search', to: '/search', label: 'Search', Icon: Search, dataTour: 'sidebar-search', visible: Boolean(profileConfig.nav.search) },
      { key: 'library', to: '/library', label: profileConfig.labels.library, Icon: FolderOpen, dataTour: 'sidebar-library', visible: Boolean(profileConfig.nav.library) },
      { key: 'playlists', to: '/playlists', label: profileConfig.labels.playlists, Icon: List, dataTour: 'sidebar-playlists', visible: Boolean(profileConfig.nav.playlists) },
      { key: 'learning-hub', to: '/learning-hub', label: 'Learning Hub', Icon: GraduationCap, dataTour: 'sidebar-learning-hub', visible: Boolean(profileConfig.nav.learningHub) },
      { key: 'tags', to: '/tags', label: 'Tags', Icon: Tag, visible: Boolean(profileConfig.nav.tags) },
      { key: 'statistics', to: '/statistics', label: 'Statistics', Icon: BarChart2, visible: Boolean(profileConfig.nav.statistics && sidebarShowStats) },
      { key: 'settings', to: '/settings', label: 'Settings', Icon: Settings, dataTour: 'sidebar-settings', visible: Boolean(profileConfig.nav.settings) },
    ],
    [profileConfig, sidebarShowStats]
  );

  // Sidebar drag & drop ordering (shared with collapsed Quick Playlists panel)
  const sidebarOrderedPlaylists = useMemo(() => {
    const savedOrder = typeof localStorage !== 'undefined' ? localStorage.getItem('playlists-sidebar-order') : null;
    return orderSidebarPlaylists(playlists, savedOrder);
  }, [playlists]);

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetIndex: number) => {
    if (draggedIndex === null || draggedIndex === targetIndex) return;

    const reordered = [...sidebarOrderedPlaylists];
    const [moved] = reordered.splice(draggedIndex, 1);
    reordered.splice(targetIndex, 0, moved);

    const newOrderIds = reordered.map(p => p.id);
    localStorage.setItem('playlists-sidebar-order', JSON.stringify(newOrderIds));
    setDraggedIndex(null);
  };

  const handlePlaylistClick = (playlistId: string) => {
    console.info(`[Playlist Navigation] Playlist clicked: id=${playlistId}`);
    setSelectedPlaylistId(playlistId);
    setIsQuickPlaylistsOpen(false);
    setQuickPlaylistSearch('');
    if (location.pathname !== '/playlists') {
      navigate('/playlists');
    }
  };

  const handleCloseQuickPlaylists = (restoreFocus = false) => {
    setIsQuickPlaylistsOpen(false);
    setQuickPlaylistSearch('');
    setPlaylistContextMenu(null);
    if (restoreFocus) {
      requestAnimationFrame(() => quickPlaylistsTriggerRef.current?.focus());
    }
  };

  const handleOpenCreateFromQuickPanel = () => {
    setIsQuickPlaylistsOpen(false);
    setQuickPlaylistSearch('');
    setPlaylistContextMenu(null);
    setShowCreateModal(true);
  };

  const handleQuickPlaylistContextMenu = (e: React.MouseEvent<HTMLButtonElement>, playlist: Playlist) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setPlaylistContextMenu({
      x: Math.round(rect.right + 6),
      y: Math.round(rect.top),
      playlist,
    });
  };

  const handlePlaylistContextMenu = (e: React.MouseEvent, playlist: Playlist) => {
    e.preventDefault();
    setPlaylistContextMenu({
      x: e.clientX,
      y: e.clientY,
      playlist
    });
  };

  const handleCreateSubmit = async () => {
    if (!newPlaylistName.trim()) return;
    await createPlaylist(newPlaylistName.trim(), newPlaylistDesc.trim());
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setSmartType('regular');
    setShowCreateModal(false);
    if (location.pathname !== '/playlists') {
      navigate('/playlists');
    }
  };

  const handleRenameSubmit = async () => {
    if (!showRenameModal || !renameName.trim()) return;
    await renamePlaylist(showRenameModal, renameName.trim(), renameDesc.trim());
    setShowRenameModal(null);
  };

  const handleTriggerCoverUpload = (playlistId: string) => {
    setCoverTargetPlaylistId(playlistId);
    coverFileInputRef.current?.click();
  };

  const handleCoverFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!coverTargetPlaylistId) return;
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        localStorage.setItem(`playlist-cover-${coverTargetPlaylistId}`, dataUrl);
        addToast('Playlist cover updated successfully.', 'success');
        setCoverTargetPlaylistId(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const getContextMenuItems = (): ContextMenuItem[] => {
    if (!playlistContextMenu) return [];
    const { playlist } = playlistContextMenu;

    return [
      {
        label: 'Play Playlist',
        icon: <Play className="w-3.5 h-3.5 fill-current" />,
        onClick: () => {
          if (playlist.videos && playlist.videos.length > 0) {
            const list = [...playlist.videos].sort((a, b) => a.order - b.order).map(pv => mapDbVideoToMediaItem(pv.video));
            playVideo(list[0], list, { mode: 'resume', studyPlaylistId: activeProfile?.kind === 'study' ? playlist.id : undefined });
          }
        }
      },
      {
        label: playlist.isPinned ? 'Unpin Playlist' : 'Pin Playlist',
        icon: <Pin className="w-3.5 h-3.5" />,
        onClick: () => togglePlaylistPin(playlist.id)
      },
      {
        label: playlist.isFavorite ? 'Remove from Favorites' : 'Add to Favorites',
        icon: <Heart className={`w-3.5 h-3.5 ${playlist.isFavorite ? 'fill-red-500 text-red-500' : ''}`} />,
        onClick: () => togglePlaylistFavorite(playlist.id)
      },
      {
        label: 'Rename...',
        icon: <Edit2 className="w-3.5 h-3.5" />,
        onClick: () => {
          setIsQuickPlaylistsOpen(false);
          setQuickPlaylistSearch('');
          setRenameName(playlist.name);
          setRenameDesc(playlist.description || '');
          setShowRenameModal(playlist.id);
        }
      },
      {
        label: 'Duplicate Playlist',
        icon: <Copy className="w-3.5 h-3.5" />,
        onClick: () => duplicatePlaylist(playlist.id)
      },
      {
        label: 'Export Playlist',
        icon: <Download className="w-3.5 h-3.5" />,
        onClick: () => exportPlaylist(playlist.id)
      },
      {
        label: 'Edit Cover',
        icon: <Upload className="w-3.5 h-3.5" />,
        onClick: () => handleTriggerCoverUpload(playlist.id)
      },
      {
        label: 'Delete Playlist',
        icon: <Trash2 className="w-3.5 h-3.5 text-red-500" />,
        onClick: () => {
          if (confirm(playlist.studySource ? 'Delete this playlist? Your original videos, registered folder and learning progress will remain available.' : `Are you sure you want to delete "${playlist.name}"?`)) {
            deletePlaylist(playlist.id);
            if (selectedPlaylistId === playlist.id) {
              setSelectedPlaylistId(null);
            }
          }
        }
      }
    ];
  };

  const collapsedActiveClass = isStudyProfile
    ? 'bg-emerald-500/15 text-emerald-400 font-extrabold ring-1 ring-emerald-500/40'
    : isKidsProfile
      ? 'bg-amber-500/15 text-amber-400 font-extrabold ring-1 ring-amber-500/40'
      : 'bg-accent-subtle text-accent font-extrabold ring-1 ring-accent/40';

  const profileDropdownContent = (
    <div
      ref={dropdownRef}
      role="menu"
      aria-label="Switch profile"
      style={isCollapsed ? { left: '80px', bottom: '16px' } : undefined}
      className={
        isCollapsed
          ? 'fixed w-56 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-2 z-[60] animate-fade-in space-y-1'
          : 'absolute bottom-20 left-4 right-4 bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-2 z-50 animate-fade-in space-y-1'
      }
    >
      <div className="px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 border-b border-zinc-800/80">
        Switch Profile
      </div>
      <div className="max-h-56 overflow-y-auto space-y-1 py-1">
        {profiles.map((p) => {
          const isActive = activeProfile?.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="menuitem"
              onClick={() => handleSelectProfile(p)}
              className={`w-full p-2.5 rounded-xl flex items-center justify-between text-left transition-colors ${
                isActive ? 'bg-red-950/40 border border-red-800/50 text-white' : 'hover:bg-zinc-800 text-zinc-300 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-xl flex-shrink-0">{p.avatar || '📚'}</span>
                <span className="text-xs font-bold truncate">{p.name}</span>
              </div>
              {isActive && <Check className="w-4 h-4 text-red-500 flex-shrink-0" />}
            </button>
          );
        })}
      </div>
      <div className="pt-1 border-t border-zinc-800/80">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setShowDropdown(false);
            setIsModalOpen(true);
          }}
          className="w-full py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors border border-zinc-700"
        >
          <Settings className="w-3.5 h-3.5 text-red-500" />
          <span>Manage Profiles</span>
        </button>
      </div>
    </div>
  );

  return (
    <aside
      ref={sidebarRef}
      style={{ width: getSidebarWidthPx(isCollapsed) }}
      id="app-sidebar-nav"
      data-collapsed={isCollapsed ? 'true' : 'false'}
      className="bg-app-surface border-r border-app-border flex flex-col h-full select-none relative shrink-0 overflow-x-hidden"
    >
      {/* Hidden cover upload input */}
      <input
        type="file"
        ref={coverFileInputRef}
        onChange={handleCoverFileChange}
        accept="image/*"
        className="hidden"
      />

      {/* Header: Hamburger toggle + Branding (wordmark hidden cleanly when collapsed) */}
      <div
        className={`h-20 flex items-center border-b border-app-border shrink-0 ${
          isCollapsed ? 'justify-center px-0' : 'px-4 gap-2'
        }`}
      >
        <SidebarTooltip
          label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          enabled={isCollapsed}
          className="relative flex justify-center shrink-0"
        >
          <button
            type="button"
            data-testid="sidebar-toggle"
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!isCollapsed}
            aria-controls="app-sidebar-nav"
            onClick={handleToggleSidebar}
            style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
            className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-zinc-300 hover:text-white hover:bg-zinc-800/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
        </SidebarTooltip>

        {!isCollapsed && (
          <div className="flex items-center gap-2 min-w-0 overflow-hidden">
            <div
              className={`p-1.5 rounded-lg flex items-center justify-center shrink-0 ${
                isStudyProfile ? 'bg-emerald-600' : isKidsProfile ? 'bg-amber-500' : 'bg-accent'
              }`}
            >
              {isStudyProfile ? (
                <GraduationCap className="text-white w-5 h-5" />
              ) : isKidsProfile ? (
                <Sparkles className="text-white w-5 h-5" />
              ) : (
                <Play className="fill-white text-white w-5 h-5" />
              )}
            </div>
            <span className="font-extrabold text-xl tracking-tight text-white font-sans whitespace-nowrap truncate">
              {isStudyProfile ? (
                <>LOCAL<span className="text-emerald-500">STUDY</span></>
              ) : isKidsProfile ? (
                <>LOCAL<span className="text-amber-500">KIDS</span></>
              ) : (
                <>LOCAL<span className="text-accent">FLIX</span></>
              )}
            </span>
          </div>
        )}
      </div>

      {/* Navigation routes */}
      <div
        className={`flex-1 overflow-y-auto overflow-x-hidden py-4 scrollbar-thin scrollbar-thumb-zinc-850 ${
          isCollapsed ? 'px-2 space-y-1.5' : 'px-2.5 space-y-4'
        }`}
      >
        {/* Primary App Navigation */}
        <nav aria-label="Primary navigation" className={isCollapsed ? 'space-y-1.5 flex flex-col items-center' : 'space-y-1'}>
          {currentVideo && (
            <SidebarTooltip
              label="Now Playing"
              enabled={isCollapsed}
              className={isCollapsed ? 'relative flex justify-center w-full' : 'relative block w-full'}
            >
              <button
                type="button"
                aria-label="Restore Full Media Player"
                onClick={() => setPlayerMode('normal')}
                className={
                  isCollapsed
                    ? 'w-11 h-11 flex items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shadow-lg shadow-emerald-500/10 hover:bg-emerald-500/25 transition-all animate-pulse mb-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400'
                    : 'w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-extrabold text-xs shadow-lg shadow-emerald-500/10 hover:bg-emerald-500/25 transition-all animate-pulse mb-2'
                }
              >
                <Play className="w-4 h-4 fill-emerald-400 text-emerald-400 shrink-0" />
                {showLabels && <span className="font-outfit uppercase tracking-wider truncate">Now Playing</span>}
              </button>
            </SidebarTooltip>
          )}

          {navItems
            .filter((item) => item.visible)
            .map(({ key, to, label, Icon, dataTour }) => (
              <SidebarTooltip
                key={key}
                label={label}
                enabled={isCollapsed}
                className={isCollapsed ? 'relative flex justify-center w-full' : 'relative block w-full'}
              >
                <NavLink
                  to={to}
                  data-tour={dataTour}
                  aria-label={isCollapsed ? label : undefined}
                  className={({ isActive }) =>
                    isCollapsed
                      ? `w-11 h-11 flex items-center justify-center rounded-xl transition-colors duration-150 group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          isActive
                            ? collapsedActiveClass
                            : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'
                        }`
                      : `w-full flex items-center gap-3 px-4 py-2.5 rounded-xl transition-colors duration-150 group relative ${
                          isActive
                            ? 'bg-accent-subtle text-accent font-extrabold border-l-4 border-accent pl-3 rounded-l-none'
                            : 'text-zinc-400 hover:text-white hover:bg-zinc-900/45 pl-4'
                        }`
                  }
                >
                  <Icon className="w-[18px] h-[18px] shrink-0 transition-transform group-hover:scale-105" />
                  {showLabels && <span className="text-xs font-semibold truncate">{label}</span>}
                </NavLink>
              </SidebarTooltip>
            ))}
        </nav>

        {/* Compact Quick Playlists icon when collapsed (distinct from Playlists/Learning Paths route icon) */}
        {isCollapsed && sidebarShowPlaylists && (
          <div className="flex flex-col items-center">
            <div className="w-8 my-1.5 border-t border-zinc-900/80" />
            <SidebarTooltip
              label="Quick Playlists"
              enabled={isCollapsed && !isQuickPlaylistsOpen}
              className="relative flex justify-center w-full"
            >
              <button
                ref={quickPlaylistsTriggerRef}
                type="button"
                data-testid="quick-playlists-trigger"
                aria-label="Quick Playlists"
                aria-expanded={isQuickPlaylistsOpen}
                aria-controls="quick-playlists-panel"
                onClick={() => {
                  setShowDropdown(false);
                  setPlaylistContextMenu(null);
                  setIsQuickPlaylistsOpen((prev) => {
                    if (prev) setQuickPlaylistSearch('');
                    return !prev;
                  });
                }}
                className={`w-11 h-11 flex items-center justify-center rounded-xl transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isQuickPlaylistsOpen
                    ? collapsedActiveClass
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900/60'
                }`}
              >
                <LibraryBig className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
              </button>
            </SidebarTooltip>
          </div>
        )}

        {/* Separator & Collapsible MY PLAYLISTS section (hidden cleanly when collapsed) */}
        {!isCollapsed && sidebarShowPlaylists && (
          <>
            <div className="pt-2 border-t border-zinc-900/80" />

            <div className="space-y-2">
              <div className="flex items-center justify-between px-2 cursor-pointer group" onClick={handleToggleExpand}>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-black uppercase text-zinc-500 tracking-wider group-hover:text-zinc-300 transition-colors">
                    My Playlists
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowCreateModal(true);
                    }}
                    className="p-1 text-zinc-500 hover:text-white transition-colors"
                    title="Create Playlist"
                    aria-label="Create Playlist"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleExpand();
                    }}
                    className="p-1 text-zinc-500 hover:text-white transition-colors"
                    title={isPlaylistsExpanded ? 'Collapse' : 'Expand'}
                    aria-label={isPlaylistsExpanded ? 'Collapse playlists' : 'Expand playlists'}
                  >
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isPlaylistsExpanded ? '' : '-rotate-90'}`} />
                  </button>
                </div>
              </div>

              {isPlaylistsExpanded && (
                <div
                  onContextMenu={(e) => {
                    if (e.target === e.currentTarget) {
                      e.preventDefault();
                      setShowCreateModal(true);
                    }
                  }}
                  className="space-y-1 pt-1 min-h-[40px]"
                >
                  {sidebarOrderedPlaylists.length === 0 ? (
                    <div className="px-2 py-3 text-zinc-650 text-xs font-semibold text-center">
                      No playlists created.
                    </div>
                  ) : (
                    sidebarOrderedPlaylists.map((playlist, idx) => {
                      const isActive = location.pathname === '/playlists' && (selectedPlaylistId === playlist.id || (!selectedPlaylistId && idx === 0));

                      return (
                        <div
                          key={playlist.id}
                          draggable
                          onDragStart={() => handleDragStart(idx)}
                          onDragOver={handleDragOver}
                          onDrop={() => handleDrop(idx)}
                          onClick={() => handlePlaylistClick(playlist.id)}
                          onContextMenu={(e) => handlePlaylistContextMenu(e, playlist)}
                          className={`w-full px-2.5 py-2 rounded-xl text-left flex items-center gap-3 transition-all duration-200 group border cursor-pointer ${
                            isActive
                              ? 'bg-[#1a0508]/40 border-red-955/45 text-red-500 font-bold border-l-red-550 border-l-2'
                              : 'hover:bg-zinc-900/60 text-zinc-400 hover:text-white border-transparent'
                          } ${draggedIndex === idx ? 'opacity-35 border-red-655 bg-red-655/5' : ''}`}
                        >
                          {!isStudyProfile && (
                            <PlaylistCoverCollage videos={playlist.videos || []} size="small" playlistId={playlist.id} playlistName={playlist.name} />
                          )}

                          <div className="flex-1 min-w-0 flex flex-col justify-center">
                            <span title={playlist.name} className="text-xs font-bold truncate text-zinc-150 group-hover:text-white">{playlist.name}</span>
                            <span className="text-[10px] text-zinc-555 mt-0.5 font-semibold">
                              {formatPlaylistSubtitle(playlist.videos, isStudyProfile)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                            <GripVertical className="w-3.5 h-3.5 text-zinc-650" />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Profile Popover Dropdown (portaled when collapsed so it never clips) */}
      {showDropdown &&
        (isCollapsed && typeof document !== 'undefined'
          ? createPortal(profileDropdownContent, document.body)
          : profileDropdownContent)}

      {/* User profile footer */}
      <div
        ref={profileTriggerRef}
        role="button"
        tabIndex={0}
        data-testid="sidebar-profile-trigger"
        aria-label={isCollapsed ? `Switch profile (${activeProfile?.name || 'Study'})` : undefined}
        aria-expanded={showDropdown}
        onClick={() => {
          setIsQuickPlaylistsOpen(false);
          setQuickPlaylistSearch('');
          setShowDropdown((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setShowDropdown((prev) => !prev);
          }
        }}
        className={`border-t border-zinc-900 bg-zinc-950/50 flex items-center cursor-pointer hover:bg-zinc-900/60 transition-colors group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
          isCollapsed ? 'justify-center p-3' : 'p-4 gap-3'
        }`}
      >
        <SidebarTooltip
          label={activeProfile?.name || 'Switch Profile'}
          enabled={isCollapsed && !showDropdown}
          className="relative flex justify-center shrink-0"
        >
          <div className="w-10 h-10 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-2xl flex-shrink-0 group-hover:border-red-600/50 transition-colors">
            {activeProfile?.avatar || '📚'}
          </div>
        </SidebarTooltip>
        {!isCollapsed && (
          <>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                {activeProfile?.name || 'Study'}
                {activeProfile?.isDefault && (
                  <span className="text-[9px] bg-red-950/80 border border-red-800/50 text-red-400 px-1.5 py-0.2 rounded font-extrabold uppercase">
                    Def
                  </span>
                )}
              </p>
              <p className="text-[10px] text-zinc-550 truncate font-medium">Purpose Profile</p>
            </div>
            <ChevronUp className={`w-4 h-4 text-zinc-500 transition-transform ${showDropdown ? 'rotate-180 text-white' : 'group-hover:text-white'}`} />
          </>
        )}
      </div>

      <ProfileManagementModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
      />

      {/* CREATE Playlist Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-outfit">Create New Playlist</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. Bollywood Favorites"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white placeholder-zinc-650 focus:outline-none focus:border-red-600 font-semibold"
                />
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Type</label>
                <select
                  value={smartType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSmartType(val);
                    if (val !== 'regular') {
                      setNewPlaylistDesc(`[Smart:${val}] Dynamic playlist for ${val} videos`);
                    } else {
                      setNewPlaylistDesc('');
                    }
                  }}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-655 font-semibold text-xs"
                >
                  <option value="regular">{isStudyProfile ? 'Manual (Add Lessons Manually)' : 'Regular (Add Movies Manually)'}</option>
                  <option value="RecentlyAdded">Smart: {profileConfig.labels.smartPlaylistAdded}</option>
                  <option value="RecentlyWatched">Smart: {profileConfig.labels.smartPlaylistRecent}</option>
                  <option value="Favorites">Smart: {profileConfig.labels.smartPlaylistFavorites}</option>
                  <option value="Completed">Smart: {profileConfig.labels.smartPlaylistCompleted}</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Description (Optional)</label>
                <textarea
                  placeholder="e.g. My favorite sci-fi series files"
                  value={newPlaylistDesc}
                  onChange={(e) => setNewPlaylistDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white placeholder-zinc-650 focus:outline-none focus:border-red-600 resize-none h-20 font-semibold"
                  disabled={smartType !== 'regular'}
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 bg-zinc-950 border border-zinc-850 hover:bg-zinc-900 text-zinc-400 hover:text-white rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateSubmit}
                className="px-4 py-2 bg-red-655 hover:bg-red-600 text-white rounded-xl transition-colors"
              >
                Create Playlist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RENAME Playlist Modal */}
      {showRenameModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white font-outfit">Edit Playlist Details</h3>
            <StudyPlaylistControls id={showRenameModal} />
            <div className="space-y-3 text-xs">
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Playlist Name</label>
                <input
                  type="text"
                  value={renameName}
                  onChange={(e) => setRenameName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-600 font-semibold"
                />
              </div>
              <div>
                <label className="text-zinc-555 block mb-1 font-bold uppercase tracking-wider text-[9px]">Description (Optional)</label>
                <textarea
                  value={renameDesc}
                  onChange={(e) => setRenameDesc(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-850 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-red-600 resize-none h-20 font-semibold"
                />
              </div>
            </div>
            <div className="flex gap-2 justify-end text-xs font-bold pt-2">
              <button
                type="button"
                onClick={() => setShowRenameModal(null)}
                className="px-4 py-2 bg-zinc-950 border border-zinc-850 text-zinc-400 hover:text-white rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRenameSubmit}
                className="px-4 py-2 bg-red-655 hover:bg-red-600 text-white rounded-xl transition-colors"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Quick Playlists Panel (collapsed sidebar only, portaled to body) */}
      <QuickPlaylistsPanel
        isOpen={isCollapsed && sidebarShowPlaylists && isQuickPlaylistsOpen}
        anchorRef={quickPlaylistsTriggerRef}
        playlists={sidebarOrderedPlaylists}
        selectedPlaylistId={selectedPlaylistId}
        isOnPlaylistsRoute={location.pathname === '/playlists'}
        isStudyProfile={isStudyProfile}
        isKidsProfile={isKidsProfile}
        viewAllLabel={isStudyProfile ? 'View All Learning Paths' : 'View All Playlists'}
        searchQuery={quickPlaylistSearch}
        onSearchChange={setQuickPlaylistSearch}
        onSelectPlaylist={handlePlaylistClick}
        onCreatePlaylist={handleOpenCreateFromQuickPanel}
        onViewAll={() => {
          handleCloseQuickPlaylists(false);
          if (location.pathname !== '/playlists') {
            navigate('/playlists');
          }
        }}
        onOpenContextMenu={handleQuickPlaylistContextMenu}
        onClose={handleCloseQuickPlaylists}
        isContextMenuOpen={Boolean(playlistContextMenu)}
        onCloseContextMenu={() => setPlaylistContextMenu(null)}
      />

      {/* Playlist Context Menu */}
      {playlistContextMenu && (
        <ContextMenu
          x={playlistContextMenu.x}
          y={playlistContextMenu.y}
          items={getContextMenuItems()}
          onClose={() => setPlaylistContextMenu(null)}
        />
      )}
    </aside>
  );
}
