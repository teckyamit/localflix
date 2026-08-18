import { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Info, Search, X, Calendar, Clock, Film, Heart, List, CheckCircle, PlusCircle, Trash2, RotateCcw, Settings, Tv, Music, GraduationCap, Flame, Target } from 'lucide-react';
import { useMediaStore, MediaItem, Playlist } from '../stores/useMediaStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useProfileStore } from '../stores/useProfileStore';
import { getProfileConfig } from '../config/profileConfig';
import { useLearningStore } from '../stores/useLearningStore';
import { learningAnalyticsService } from '../services/learningAnalyticsService';
import { cleanMovieTitle, cleanMediaTitle, getPlaylistContentType, formatDuration } from '../utils/mediaUtils';
import MediaCard from '../components/MediaCard';
import MediaArtwork from '../components/common/MediaArtwork';
import ContextMenu, { ContextMenuItem } from '../components/ContextMenu';
import EmptyState from '../components/common/EmptyState';
import MetricCard from '../components/common/MetricCard';

interface RowData {
  id: string;
  title: string;
  items: (MediaItem | Playlist)[];
  type: 'video' | 'playlist';
}

interface ScrollRowProps {
  title: string;
  count: number;
  onViewAll?: () => void;
  children: React.ReactNode;
}

function ScrollRow({ title, count, onViewAll, children }: ScrollRowProps) {
  const rowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY === 0) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    };

    let isDown = false;
    let startX = 0;
    let scrollLeft = 0;

    const handleMouseDown = (e: MouseEvent) => {
      isDown = true;
      startX = e.pageX - el.offsetLeft;
      scrollLeft = el.scrollLeft;
    };

    const handleMouseLeave = () => {
      isDown = false;
    };

    const handleMouseUp = () => {
      isDown = false;
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - el.offsetLeft;
      const walk = (x - startX) * 1.5;
      el.scrollLeft = scrollLeft - walk;
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('mousedown', handleMouseDown);
    el.addEventListener('mouseleave', handleMouseLeave);
    el.addEventListener('mouseup', handleMouseUp);
    el.addEventListener('mousemove', handleMouseMove);

    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('mousedown', handleMouseDown);
      el.removeEventListener('mouseleave', handleMouseLeave);
      el.removeEventListener('mouseup', handleMouseUp);
      el.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <div className="space-y-4 select-none">
      <div className="flex items-baseline justify-between px-8">
        <div className="flex items-baseline gap-2">
          <h3 className="text-lg md:text-xl font-black font-outfit tracking-wide text-white">{title}</h3>
          <span className="text-xs text-zinc-550 font-bold">({count})</span>
        </div>
        {onViewAll && (
          <button
            onClick={onViewAll}
            className="text-xs font-bold text-red-500 hover:text-red-400 transition-colors flex items-center gap-0.5"
          >
            View All <span className="text-sm">→</span>
          </button>
        )}
      </div>

      <div
        ref={rowRef}
        className="flex gap-5 overflow-x-auto px-8 pb-5 scrollbar-none no-scrollbar cursor-grab active:cursor-grabbing"
      >
        {children}
      </div>
    </div>
  );
}

export default function Home() {
  const {
    mediaItems,
    playlists,
    fetchLibrary,
    fetchPlaylists,
    selectedMediaItem,
    setSelectedMediaItem,
    toggleFavorite,
    addVideoToPlaylist
  } = useMediaStore();

  const { activeProfile, fetchActiveProfile } = useProfileStore();

  const navigate = useNavigate();
  const playVideo = usePlayerStore((state) => state.playVideo);
  const currentVideo = usePlayerStore((state) => state.currentVideo);
  const currentTime = usePlayerStore((state) => state.currentTime);
  const duration = usePlayerStore((state) => state.duration);
  const playerMode = usePlayerStore((state) => state.playerMode);
  const setPlayerMode = usePlayerStore((state) => state.setPlayerMode);

  const [searchQuery, setSearchQuery] = useState('');

  // Right click Context menu state
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; item: MediaItem | Playlist; type: 'video' | 'playlist' } | null>(null);

  // Keyboard navigation focus state [rowIndex, colIndex]
  const [focusPosition, setFocusPosition] = useState<{ row: number; col: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Fetch library items on load
  useEffect(() => {
    fetchLibrary();
    fetchPlaylists();
    if (fetchActiveProfile) fetchActiveProfile();
  }, [fetchLibrary, fetchPlaylists, fetchActiveProfile]);

  // Set default hero featured video
  const featuredMedia = mediaItems.find((item) => item.id === '1') || mediaItems[0];

  // Organize rows
  const continueWatching = useMemo(() => mediaItems.filter((item) => {
    const pos = item.watchHistory?.lastPosition || 0;
    const dur = item.watchHistory?.duration || item.duration || 0;
    const pct = dur > 0 ? (pos / dur) * 100 : 0;
    const rem = dur > 0 ? (dur - pos) : 999999;
    const completed = dur > 0 && (pct >= 95 || rem <= 60);
    return pos > 5 && !completed;
  }), [mediaItems]);

  const recentlyAdded = useMemo(() => [...mediaItems].sort((a, b) => {
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateB - dateA;
  }), [mediaItems]);

  const favorites = useMemo(() => mediaItems.filter((item) => Boolean(item.favorites)), [mediaItems]);

  const mostWatched = useMemo(() => [...mediaItems].filter(
    (item) => (item.watchHistory?.playCount && item.watchHistory.playCount > 0) || item.watchHistory?.completed
  ).sort((a, b) => (b.watchHistory?.playCount || 0) - (a.watchHistory?.playCount || 0)), [mediaItems]);

  const recentlyPlayed = useMemo(() => mediaItems.filter(
    (item) => Boolean(item.watchHistory?.lastWatched)
  ).sort((a, b) => {
    const timeA = a.watchHistory?.lastWatched ? new Date(a.watchHistory.lastWatched).getTime() : 0;
    const timeB = b.watchHistory?.lastWatched ? new Date(b.watchHistory.lastWatched).getTime() : 0;
    return timeB - timeA;
  }), [mediaItems]);

  const [configVersion, setConfigVersion] = useState(0);

  useEffect(() => {
    const handleConfigUpdate = () => setConfigVersion((v) => v + 1);
    window.addEventListener('profile-config-updated', handleConfigUpdate);
    return () => window.removeEventListener('profile-config-updated', handleConfigUpdate);
  }, []);

  const profileConfig = useMemo(() => {
    return getProfileConfig(activeProfile);
  }, [activeProfile, configVersion]);

  // Construct active rows array
  const rows = useMemo<RowData[]>(() => {
    const list: RowData[] = [];

    if (continueWatching.length > 0) {
      list.push({ id: 'continue', title: profileConfig.labels.continueWatching, items: continueWatching, type: 'video' });
    }
    list.push({ id: 'recent', title: profileConfig.labels.recentlyAdded, items: recentlyAdded, type: 'video' });
    if (favorites.length > 0) {
      list.push({ id: 'favorites', title: 'My Favorites', items: favorites, type: 'video' });
    }
    if (mostWatched.length > 0) {
      const mostWatchedTitle = profileConfig.branding.type === 'education' ? 'Most Watched Courses & Lessons' : 'Most Watched Movies & Shows';
      list.push({ id: 'most_watched', title: mostWatchedTitle, items: mostWatched, type: 'video' });
    }
    if (playlists.length > 0) {
      list.push({ id: 'playlists', title: profileConfig.labels.playlists, items: playlists, type: 'playlist' });
    }
    if (recentlyPlayed.length > 0) {
      list.push({ id: 'recently_played', title: 'Recently Played', items: recentlyPlayed, type: 'video' });
    }
    return list;
  }, [continueWatching, recentlyAdded, favorites, mostWatched, playlists, recentlyPlayed, profileConfig]);

  // Stats Memo Calculations
  const moviesCount = useMemo(() => mediaItems.filter(item => item.mediaType === 'MOVIE' || (!item.mediaType && item.type === 'MOVIE')).length, [mediaItems]);
  const tvShowsCount = useMemo(() => mediaItems.filter(item => item.mediaType === 'TV_SHOW' || (!item.mediaType && item.type === 'EPISODE')).length, [mediaItems]);
  const musicVideosCount = useMemo(() => mediaItems.filter(item => item.mediaType === 'MUSIC_VIDEO').length, [mediaItems]);
  const favoritesCount = useMemo(() => mediaItems.filter(item => Boolean(item.favorites)).length, [mediaItems]);
  const playlistsCount = playlists.length;
  const watchTimeStr = useMemo(() => {
    const totalSeconds = mediaItems
      .filter((item) => Boolean(item.watchHistory && item.watchHistory.lastPosition > 0))
      .reduce((acc, item) => acc + (item.watchHistory?.lastPosition || 0), 0);
    const hrs = totalSeconds / 3600;
    if (hrs >= 1) {
      return `${hrs.toFixed(1)}h`;
    }
    return `${Math.round(totalSeconds / 60)}m`;
  }, [mediaItems]);

  const [analyticsVersion, setAnalyticsVersion] = useState(0);
  useEffect(() => {
    return learningAnalyticsService.subscribe(() => {
      setAnalyticsVersion((v) => v + 1);
    });
  }, []);

  const learningPrefs = useLearningStore();
  const dashboardSummary = useMemo(() => learningAnalyticsService.getDashboardSummary(learningPrefs), [learningPrefs, analyticsVersion]);
  const streakInfo = dashboardSummary.streak;
  const goalProgress = dashboardSummary.dailyGoal;



  // Filter search queries
  const filteredItems = mediaItems.filter((item) =>
    item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.genre && item.genre.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Keyboard navigation logic
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in search input or modal is open
      if (document.activeElement?.tagName === 'INPUT' || selectedMediaItem) return;

      if (!focusPosition) {
        // Initialize focus on first card
        if (rows.length > 0 && rows[0].items.length > 0) {
          setFocusPosition({ row: 0, col: 0 });
          e.preventDefault();
        }
        return;
      }

      const { row, col } = focusPosition;
      const currentRow = rows[row];

      switch (e.key) {
        case 'ArrowLeft':
          if (col > 0) {
            setFocusPosition({ row, col: col - 1 });
            e.preventDefault();
          }
          break;
        case 'ArrowRight':
          if (col < currentRow.items.length - 1) {
            setFocusPosition({ row, col: col + 1 });
            e.preventDefault();
          }
          break;
        case 'ArrowUp':
          if (row > 0) {
            const nextRow = rows[row - 1];
            // Snap to closest column index
            const nextCol = Math.min(col, nextRow.items.length - 1);
            setFocusPosition({ row: row - 1, col: nextCol });
            e.preventDefault();
          }
          break;
        case 'ArrowDown':
          if (row < rows.length - 1) {
            const nextRow = rows[row + 1];
            const nextCol = Math.min(col, nextRow.items.length - 1);
            setFocusPosition({ row: row + 1, col: nextCol });
            e.preventDefault();
          }
          break;
        case 'Enter':
          {
            const activeItem = currentRow.items[col];
            if (currentRow.type === 'video') {
              playVideo(activeItem as MediaItem);
            } else {
              // Open playlist
              const playlistItem = activeItem as Playlist;
              console.info('Opening Playlist:', playlistItem.name);
            }
            e.preventDefault();
          }
          break;
        case 'Escape':
          setFocusPosition(null);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [focusPosition, rows, selectedMediaItem, playVideo]);

  // Scroll focused item into view
  useEffect(() => {
    if (focusPosition) {
      const activeEl = document.querySelector('.ring-4');
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }
  }, [focusPosition]);

  // Context Menu trigger
  const handleCardContextMenu = (e: React.MouseEvent, item: MediaItem | Playlist, type: 'video' | 'playlist') => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      item,
      type
    });
  };

  // Generate context menu item actions
  const getContextMenuItems = (): ContextMenuItem[] => {
    if (!contextMenu) return [];

    const { item, type } = contextMenu;
    const menuActions: ContextMenuItem[] = [];

    if (type === 'video') {
      const video = item as MediaItem;

      // 1. Play option
      menuActions.push({
        label: 'Play Video',
        icon: <Play className="w-3.5 h-3.5 fill-current" />,
        onClick: () => playVideo(video)
      });

      // 2. Favorite option
      const isFav = !!video.favorites;
      menuActions.push({
        label: isFav ? 'Remove from Favorites' : 'Add to Favorites',
        icon: <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-red-500 text-red-500' : ''}`} />,
        onClick: () => toggleFavorite(video.id)
      });

      // 3. Mark as Watched option
      const pos = video.watchHistory?.lastPosition || 0;
      const dur = video.watchHistory?.duration || video.duration || 0;
      const pct = dur > 0 ? (pos / dur) * 100 : 0;
      const rem = dur > 0 ? (dur - pos) : 999999;
      const isWatched = dur > 0 && (pct >= 95 || rem <= 60);

      menuActions.push({
        label: isWatched ? 'Mark as Unwatched' : 'Mark as Watched',
        icon: <CheckCircle className="w-3.5 h-3.5" />,
        onClick: async () => {
          if (window.api?.saveProgress) {
            await window.api.saveProgress(
              video.id,
              isWatched ? 0 : video.duration || 120,
              video.duration || 120
            );
            fetchLibrary();
          }
        }
      });

      // 3.5 Restart Video option (only if there is progress)
      if (pos > 0) {
        menuActions.push({
          label: 'Restart Video',
          icon: <RotateCcw className="w-3.5 h-3.5" />,
          onClick: async () => {
            if (window.api?.saveProgress) {
              await window.api.saveProgress(video.id, 0, video.duration || 120);
              fetchLibrary();
            }
          }
        });
      }

      // 4. Add to Playlist option
      playlists.forEach((playlist) => {
        menuActions.push({
          label: `Add to "${playlist.name}"`,
          icon: <PlusCircle className="w-3.5 h-3.5" />,
          onClick: () => addVideoToPlaylist(playlist.id, video.id)
        });
      });
    } else {
      const playlist = item as Playlist;
      menuActions.push({
        label: 'Delete Playlist',
        icon: <Trash2 className="w-3.5 h-3.5" />,
        onClick: () => console.info('Delete playlist triggered for:', playlist.name)
      });
    }

    return menuActions;
  };  // Find the last watched movie/media.
  const lastWatchedItem = recentlyPlayed[0];

  // If no last watched item exists, fallback to featured item or show "Start watching your collection"
  const heroItem = lastWatchedItem || featuredMedia;

  const isStudy = profileConfig.branding.type === 'education';
  const heroTitle = heroItem ? cleanMediaTitle(heroItem.title, isStudy) : '';
  const heroSavedTime = heroItem?.watchHistory?.lastPosition || 0;
  const heroDuration = heroItem?.watchHistory?.duration || heroItem?.duration || 0;
  const heroProgress = heroDuration > 0 ? (heroSavedTime / heroDuration) * 100 : 0;

  const greetingTime = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  return (
    <div
      ref={containerRef}
      className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text animate-fade-in relative select-none"
      onClick={() => setFocusPosition(null)}
    >
      {/* Header Search bar */}
      <header className="sticky top-0 z-40 bg-app-bg/80 backdrop-blur-md px-8 py-5 flex items-center justify-between border-b border-app-border select-none">
        <div className="flex flex-col">
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-app-text-muted">
            {isStudy ? greetingTime : 'Welcome Back'}
          </span>
          <h2 className="text-lg md:text-xl font-black text-app-text font-outfit tracking-tight">
            {isStudy
              ? `Ready to continue learning${activeProfile?.name ? `, ${activeProfile.name}` : ''}?`
              : (activeProfile?.name ? `${activeProfile.name}` : 'Streaming Hub')
            }
          </h2>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative w-72 md:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-app-text-muted" />
            <input
              type="text"
              placeholder={profileConfig.labels.searchPlaceholder}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-app-surface border border-app-border rounded-full py-2.5 pl-10 pr-10 text-xs text-app-text placeholder:text-app-text-muted focus:outline-none focus:border-accent transition-colors"
            />
            {searchQuery ? (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-app-text-muted hover:text-app-text"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[9px] font-extrabold bg-app-card border border-app-border text-app-text-muted px-1.5 py-0.5 rounded shadow-sm">
                Ctrl + K
              </kbd>
            )}
          </div>

          <button
            onClick={() => navigate('/settings')}
            className="p-2 rounded-xl bg-app-surface hover:bg-app-card border border-app-border text-app-text-muted hover:text-app-text transition-all active:scale-95"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>

          <div
            onClick={() => navigate('/')}
            className="w-9 h-9 rounded-full bg-app-surface border border-app-border flex items-center justify-center text-lg hover:border-accent cursor-pointer transition-all active:scale-95"
            title="Switch Profile"
          >
            {activeProfile?.avatar || '📚'}
          </div>
        </div>
      </header>

      {/* Now Playing Background Active Banner Card */}
      {currentVideo && (
        <div className="mx-8 mt-6 p-4 rounded-3xl bg-gradient-to-r from-emerald-950/80 via-zinc-950/90 to-zinc-950 border border-emerald-500/30 shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex items-center justify-between gap-6 backdrop-blur-xl animate-fade-in font-sans">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 relative border border-white/10 bg-zinc-900 shadow-md">
              <MediaArtwork
                src={currentVideo.posterPath || (currentVideo as any).thumbnail}
                title={currentVideo.title || currentVideo.fileName}
                type={currentVideo.type}
                className="w-full h-full object-cover"
                aspectRatio="fill"
                showBadges={false}
              />
            </div>

            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-widest font-mono">
                  Active Playback
                </span>
                <span className="text-xs text-zinc-400 font-mono font-bold">
                  {formatDuration(currentTime)} / {formatDuration(duration)}
                </span>
              </div>
              <h3 className="text-sm md:text-base font-black text-white truncate font-outfit mt-0.5">
                {currentVideo.title || currentVideo.fileName}
              </h3>
              <p className="text-xs font-semibold text-zinc-400 truncate">
                {(currentVideo as any).artist || currentVideo.album || 'Playing in background'}
              </p>
            </div>
          </div>

          <button
            onClick={() => setPlayerMode('normal')}
            className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs shadow-lg shadow-emerald-600/30 flex items-center gap-2 transition-all hover:scale-105 active:scale-95 shrink-0"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Resume Player</span>
          </button>
        </div>
      )}

      {searchQuery ? (
        /* Search results layout */
        <div className="px-8 py-6">
          <h3 className="text-xl font-bold mb-6 text-app-text-muted">Search Results for &quot;{searchQuery}&quot;</h3>
          {filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-app-text-muted">
              <Film className="w-16 h-16 stroke-1 mb-4 text-app-border" />
              <p className="text-lg">No media found matching your search</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-6">
              {filteredItems.map((item) => (
                <MediaCard
                  key={item.id}
                  item={item}
                  onSelect={setSelectedMediaItem}
                  onContextMenu={(e) => handleCardContextMenu(e, item, 'video')}
                />
              ))}
            </div>
          )}
        </div>
      ) : mediaItems.length === 0 ? (
        <div className="py-12">
          <EmptyState
            type="library"
            title="No media has been added yet."
            description="Add a folder target containing your local videos to build your offline streaming catalog."
            actionText="Add Folder Target"
            onAction={() => navigate('/library')}
          />
        </div>
      ) : (
        /* Standard Dashboard categories rows list */
        <>
          {/* Hero Banner Section */}
          {heroItem && (
            <section className="relative w-full h-[50vh] min-h-[400px] max-h-[550px] overflow-hidden select-none bg-app-surface/20 mb-8 border-b border-app-border">
              <div className="absolute inset-0">
                <MediaArtwork
                  src={heroItem.backdropPath || heroItem.posterPath}
                  title={heroTitle}
                  fileName={heroItem.fileName}
                  type={heroItem.type}
                  year={heroItem.year}
                  resolution={heroItem.resolution}
                  className="w-full h-full"
                  aspectRatio="fill"
                  showBadges={false}
                />
                {/* Cinematic overlays using theme variables */}
                <div 
                  className="absolute inset-0 z-10" 
                  style={{ background: 'linear-gradient(to right, var(--hero-gradient-from), var(--hero-gradient-via), transparent)' }}
                />
                <div 
                  className="absolute inset-0 z-10" 
                  style={{ background: 'linear-gradient(to top, var(--hero-gradient-from), transparent)' }}
                />
              </div>

              <div className="absolute bottom-10 left-8 md:left-12 max-w-2xl z-20 flex flex-col items-start space-y-4">
                <span className={`text-[9px] font-extrabold px-2.5 py-1 rounded-md tracking-widest uppercase shadow-lg ${profileConfig.branding.badgeBg}`}>
                  {lastWatchedItem ? profileConfig.labels.continueWatching : profileConfig.branding.heroBadge}
                </span>

                <h1 className="text-3xl md:text-5xl font-black font-outfit text-app-text tracking-tight leading-none drop-shadow-md">
                  {lastWatchedItem ? heroTitle : (profileConfig.branding.type === 'education' ? 'Start learning from your courses' : 'Start watching your collection')}
                </h1>

                <p className="text-xs md:text-sm text-app-text-secondary line-clamp-3 leading-relaxed drop-shadow-sm max-w-xl">
                  {lastWatchedItem
                    ? (heroItem?.description || profileConfig.branding.heroSubtitle)
                    : (profileConfig.branding.type === 'education' 
                        ? 'Welcome to LocalStudy. Scan folder targets to index your course modules, curate playlists, and track your study time.' 
                        : 'Welcome to LocalFlix. Scan folder targets to index your movie library, curate custom video playlists, and track your statistics.')
                  }
                </p>

                {/* Progress Bar */}
                {lastWatchedItem && heroProgress > 0 && (
                  <div className="w-72 md:w-96 flex items-center gap-3">
                    <div className="flex-1 bg-app-card h-2 rounded-full overflow-hidden border border-app-border">
                      <div
                        className="h-full bg-accent rounded-full"
                        style={{ width: `${heroProgress}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-bold text-app-text-muted whitespace-nowrap">
                      {Math.round(heroProgress)}% Completed
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  {heroItem ? (
                    <>
                      <button
                        onClick={() => playVideo(heroItem)}
                        className="bg-accent hover:opacity-90 text-white px-6 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-xl hover:scale-105 active:scale-95 transition-all"
                      >
                        <Play className="w-3.5 h-3.5 fill-white text-white" />
                        {lastWatchedItem ? 'Resume Play' : 'Play Now'}
                      </button>
                      <button
                        onClick={() => setSelectedMediaItem(heroItem)}
                        className="bg-app-surface/90 hover:bg-app-card text-app-text px-6 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 border border-app-border backdrop-blur-md shadow-xl hover:scale-105 active:scale-95 transition-all"
                      >
                        <Info className="w-3.5 h-3.5" />
                        More Info
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => navigate('/library')}
                      className="bg-red-605 hover:bg-red-505 text-white px-6 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-xl hover:scale-105 active:scale-95 transition-all"
                    >
                      <span>📂</span>
                      Configure Folders
                    </button>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Quick Stats Section */}
          <section className="px-8 mb-10 relative z-20 select-none">
            {profileConfig.branding.type === 'education' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {/* 1. Favorites Card */}
                <MetricCard
                  title="Favorites"
                  value={favoritesCount}
                  icon={Heart}
                  variant="amber"
                  onClick={() => navigate('/search?filter=favorites')}
                />

                {/* 2. Course Playlists Card */}
                <MetricCard
                  title={profileConfig.labels.playlists}
                  value={playlistsCount}
                  icon={GraduationCap}
                  variant="emerald"
                  onClick={() => navigate('/playlists')}
                />

                {/* 3. Learning Time Card */}
                <MetricCard
                  title={profileConfig.labels.watchTime}
                  value={watchTimeStr}
                  icon={Clock}
                  variant="blue"
                  onClick={() => navigate('/learning-hub')}
                />

                {/* 4. Current Streak Summary Card */}
                <div
                  onClick={() => navigate('/learning-hub')}
                  className="bg-app-card border border-app-card-border hover:border-amber-500/40 p-4 rounded-2xl flex flex-col justify-between transition-all cursor-pointer shadow-lg group hover:scale-[1.02]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-app-text-muted uppercase tracking-wider">Current Streak</span>
                    <div className="p-1.5 bg-amber-500/10 text-amber-400 rounded-lg">
                      <Flame className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="pt-2">
                    {streakInfo.currentStreak > 0 ? (
                      <>
                        <p className="text-xl font-black text-white font-outfit">🔥 {streakInfo.currentStreak} Days</p>
                        <p className="text-[10px] font-semibold text-amber-400">Best: {streakInfo.bestStreak} Days</p>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-extrabold text-white">No streak yet</p>
                        <p className="text-[10px] font-bold text-amber-400 group-hover:underline mt-0.5">Start Learning →</p>
                      </>
                    )}
                  </div>
                </div>

                {/* 5. Daily Goal Summary Card */}
                <div
                  onClick={() => navigate('/learning-hub')}
                  className="bg-app-card border border-app-card-border hover:border-emerald-500/40 p-4 rounded-2xl flex flex-col justify-between transition-all cursor-pointer shadow-lg group hover:scale-[1.02]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold text-app-text-muted uppercase tracking-wider">Today's Goal</span>
                    <div className="p-1.5 bg-emerald-500/10 text-emerald-400 rounded-lg">
                      <Target className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="pt-2 space-y-1.5">
                    {goalProgress.isConfigured ? (
                      <>
                        <div className="flex items-baseline justify-between">
                          <p className="text-sm font-black text-white font-outfit">
                            {goalProgress.goalType === 'minutes' ? goalProgress.formattedCurrent : goalProgress.current} / {goalProgress.target} <span className="text-[10px] text-zinc-400 font-bold">{goalProgress.goalType}</span>
                          </p>
                          <span className="text-[10px] font-extrabold text-emerald-400">{goalProgress.percent}%</span>
                        </div>
                        <div className="w-full bg-zinc-950 rounded-full h-1.5 overflow-hidden border border-zinc-850">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${goalProgress.percent}%` }}
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-extrabold text-white">No goal set</p>
                        <p className="text-[10px] font-bold text-emerald-400 group-hover:underline">Configure Goal →</p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
                {profileConfig.nav.movies && (
                  <MetricCard
                    title={profileConfig.labels.movies}
                    value={moviesCount}
                    icon={Film}
                    variant="accent"
                    onClick={() => navigate('/movies')}
                  />
                )}

                {profileConfig.nav.tvShows && (
                  <MetricCard
                    title={profileConfig.labels.tvShows}
                    value={tvShowsCount}
                    icon={Tv}
                    variant="blue"
                    onClick={() => navigate('/tv')}
                  />
                )}

                {profileConfig.nav.music && (
                  <MetricCard
                    title={profileConfig.labels.music}
                    value={musicVideosCount}
                    icon={Music}
                    variant="purple"
                    onClick={() => navigate('/music')}
                  />
                )}

                <MetricCard
                  title="Favorites"
                  value={favoritesCount}
                  icon={Heart}
                  variant="amber"
                  onClick={() => navigate('/search?filter=favorites')}
                />

                {profileConfig.nav.playlists && (
                  <MetricCard
                    title={profileConfig.labels.playlists}
                    value={playlistsCount}
                    icon={List}
                    variant="purple"
                    onClick={() => navigate('/playlists')}
                  />
                )}

                <MetricCard
                  title={profileConfig.labels.watchTime}
                  value={watchTimeStr}
                  icon={Clock}
                  variant="zinc"
                  onClick={() => navigate('/statistics')}
                />
              </div>
            )}
          </section>

          {/* Dynamic Category Rows */}
          <div className="pb-16 space-y-10 relative z-20">
            {rows.map((rowData, rIdx) => {
              let onViewAll = () => { };
              if (rowData.id === 'continue') onViewAll = () => navigate('/search?filter=continue');
              else if (rowData.id === 'recent') onViewAll = () => navigate('/library');
              else if (rowData.id === 'favorites') onViewAll = () => navigate('/search?filter=favorites');
              else if (rowData.id === 'most_watched') onViewAll = () => navigate('/statistics');
              else if (rowData.id === 'playlists') onViewAll = () => navigate('/playlists');
              else if (rowData.id === 'recently_played') onViewAll = () => navigate('/statistics');

              return (
                <ScrollRow
                  key={rowData.id}
                  title={rowData.title}
                  count={rowData.items.length}
                  onViewAll={onViewAll}
                >
                  {rowData.items.map((item, cIdx) => {
                    const isFocused = focusPosition?.row === rIdx && focusPosition?.col === cIdx;

                    if (rowData.type === 'video') {
                      const videoItem = item as MediaItem;
                      return (
                        <MediaCard
                          key={videoItem.id}
                          item={videoItem}
                          onSelect={setSelectedMediaItem}
                          isFocused={isFocused}
                          onContextMenu={(e) => handleCardContextMenu(e, videoItem, 'video')}
                        />
                      );
                    } else {
                      const playlistItem = item as Playlist;
                      const detectedType = getPlaylistContentType(playlistItem.name, playlistItem.videos || []);
                      const isStudyProfile = profileConfig.branding.type === 'education';

                      if (isStudyProfile) {
                        const totalLessons = playlistItem.videos?.length || 0;
                        let completedLessons = 0;
                        let totalDuration = 0;
                        let remainingTime = 0;

                        (playlistItem.videos || []).forEach((pv) => {
                          const v = pv.video as any;
                          const history = Array.isArray(v?.watchHistory) ? v.watchHistory[0] : v?.watchHistory;
                          const dur = v?.duration || history?.duration || 0;
                          const pos = history?.lastPosition || 0;
                          totalDuration += dur;
                          if (history?.completed) {
                            completedLessons++;
                          } else {
                            remainingTime += Math.max(0, dur - pos);
                          }
                        });

                        const progressPct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
                        const remainingMins = Math.round(remainingTime / 60);

                        return (
                          <div
                            key={playlistItem.id}
                            onContextMenu={(e) => handleCardContextMenu(e, playlistItem, 'playlist')}
                            onClick={() => navigate('/playlists')}
                            className={`relative flex-none w-44 h-64 rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 p-4 flex flex-col justify-between group cursor-pointer transition-all duration-300 ${
                              isFocused
                                ? 'ring-3 ring-emerald-500 scale-105 shadow-2xl shadow-emerald-950/65'
                                : 'hover:scale-105 hover:border-zinc-700 hover:shadow-2xl'
                            }`}
                          >
                            <MediaArtwork
                              src={playlistItem.coverImage}
                              title={playlistItem.name}
                              type="COURSE"
                              className="absolute inset-0 w-full h-full opacity-20 z-[-1]"
                              aspectRatio="fill"
                              showBadges={false}
                            />
                            
                            {/* Textual Header (No Playlist Icon) */}
                            <div className="z-10 space-y-1">
                              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 px-2 py-0.5 bg-emerald-500/10 rounded-md border border-emerald-500/20 inline-block">
                                Course • {totalLessons} Lessons
                              </span>
                            </div>

                            {/* Textual Course Progress */}
                            <div className="z-10 space-y-2">
                              <h4 className="font-extrabold text-sm text-white line-clamp-2 group-hover:text-emerald-400 transition-colors leading-tight">
                                {playlistItem.name}
                              </h4>
                              
                              <div className="space-y-1">
                                <div className="flex justify-between items-center text-[10px] font-semibold text-zinc-400">
                                  <span>{progressPct}% Done</span>
                                  <span>{remainingMins > 0 ? `${remainingMins}m left` : 'Completed'}</span>
                                </div>
                                <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                                  <div 
                                    className="bg-emerald-500 h-full rounded-full transition-all duration-300" 
                                    style={{ width: `${progressPct}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      // Entertainment Profile Playlist Card (Unchanged with Badge Icon)
                      const badgeStyle = 
                        detectedType === 'MUSIC' ? 'bg-purple-600/10 text-purple-400' :
                        detectedType === 'TV_SHOW' ? 'bg-blue-600/10 text-blue-400' :
                        detectedType === 'MOVIE' ? 'bg-red-600/10 text-red-500' : 'bg-indigo-600/10 text-indigo-400';

                      const BadgeIcon = 
                        detectedType === 'MUSIC' ? Music :
                        detectedType === 'TV_SHOW' ? Tv :
                        detectedType === 'MOVIE' ? Film : List;

                      return (
                        <div
                          key={playlistItem.id}
                          onContextMenu={(e) => handleCardContextMenu(e, playlistItem, 'playlist')}
                          onClick={() => navigate('/playlists')}
                          className={`relative flex-none w-44 h-64 rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 p-4 flex flex-col justify-end group cursor-pointer transition-all duration-300 ${isFocused
                              ? 'ring-3 ring-red-600 scale-105 shadow-2xl shadow-red-950/65'
                              : 'hover:scale-105 hover:border-zinc-700 hover:shadow-2xl'
                            }`}
                        >
                          <MediaArtwork
                            src={playlistItem.coverImage}
                            title={playlistItem.name}
                            type={detectedType}
                            className="absolute inset-0 w-full h-full opacity-30 z-[-1]"
                            aspectRatio="fill"
                            showBadges={false}
                          />
                          <div className="z-10 space-y-2 pointer-events-none">
                            <div className={`p-2 rounded-xl w-fit ${badgeStyle}`}>
                              <BadgeIcon className="w-4 h-4" />
                            </div>
                            <h4 className="font-extrabold text-sm text-white line-clamp-1 group-hover:text-red-405 transition-colors">{playlistItem.name}</h4>
                            <p className="text-[10px] text-zinc-550 line-clamp-2 leading-relaxed">{playlistItem.description || 'Playlist custom queue.'}</p>
                          </div>
                        </div>
                      );
                    }
                  })}
                </ScrollRow>
              );
            })}
          </div>
        </>
      )}

      {/* Detail Overlay Modal */}
      {selectedMediaItem && (
        <DetailModal item={selectedMediaItem} onClose={() => setSelectedMediaItem(null)} />
      )}

      {/* Right Click Context Menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={getContextMenuItems()}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}

// Sub-component for Media detail modal
function DetailModal({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  const playVideo = usePlayerStore((state) => state.playVideo);
  const displayTitle = cleanMovieTitle(item.title);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl">

        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 bg-black/60 border border-zinc-800 text-zinc-400 hover:text-white p-2 rounded-full backdrop-blur-sm transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative h-64 md:h-96 bg-zinc-950">
          <MediaArtwork
            src={item.backdropPath || item.posterPath}
            title={item.title}
            fileName={item.fileName}
            type={item.type}
            year={item.year}
            resolution={item.resolution}
            className="w-full h-full"
            aspectRatio="fill"
            showBadges={false}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-transparent to-transparent" />
          <div className="absolute bottom-6 left-6 md:left-8 flex flex-col items-start">
            <h2 className="text-3xl md:text-4xl font-black font-outfit text-white tracking-tight mb-4 drop-shadow">
              {displayTitle}
            </h2>
            <button
              onClick={() => {
                playVideo(item);
                onClose();
              }}
              className="bg-white hover:bg-zinc-200 text-black px-6 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all transform hover:scale-105"
            >
              <Play className="w-3.5 h-3.5 fill-black text-black" />
              Resume/Play Now
            </button>
          </div>
        </div>

        <div className="p-6 md:p-8 grid md:grid-cols-3 gap-6 bg-zinc-900 border-t border-zinc-850">
          <div className="md:col-span-2 space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-zinc-400">
              {item.year && (
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  {item.year}
                </span>
              )}
              {item.duration && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {Math.round(item.duration / 60)}m
                </span>
              )}
              <span className="bg-red-655/15 text-red-500 px-2 py-0.5 rounded border border-red-500/20 text-[10px] tracking-wide uppercase font-bold">
                {item.type}
              </span>
              {item.season && (
                <span className="bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded text-[10px] font-bold">
                  Season {item.season} Episode {item.episode}
                </span>
              )}
            </div>

            <p className="text-sm md:text-base text-zinc-300 leading-relaxed">
              {item.description || 'No description available for this local file.'}
            </p>
          </div>

          <div className="space-y-4 text-xs border-l border-zinc-800/60 pl-6">
            <div>
              <span className="text-zinc-500 block mb-1 font-bold uppercase tracking-wider text-[9px]">Genres</span>
              <span className="text-zinc-300 font-medium">{item.genre || 'Unknown'}</span>
            </div>
            <div>
              <span className="text-zinc-500 block mb-1 font-bold uppercase tracking-wider text-[9px]">File Info</span>
              <span className="text-zinc-350 block font-mono font-medium truncate mb-1" title={item.filePath}>
                {item.fileName}
              </span>
              <span className="text-zinc-500 font-mono text-[10px]">
                Size: {(item.fileSize / (1024 * 1024 * 1024)).toFixed(2)} GB
              </span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
