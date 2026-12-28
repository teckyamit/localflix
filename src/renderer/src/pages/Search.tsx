import { useAvailability } from '../hooks/useAvailability';
import { category, isMusic, resumable } from '../../../shared/catalog';
import { getCleanMediaDisplayTitle } from '../utils/upNextResolver';
import { formatDisplayTitle } from '../../../shared/displayTitle';
import { useState, useEffect, useMemo, useRef } from 'react';
import { Search as SearchIcon, X, Clock, Trash2, ShieldAlert, Play, Info, Heart, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { useMediaStore, MediaItem } from '../stores/useMediaStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useProfileStore } from '../stores/useProfileStore';
import { getProfileConfig } from '../config/profileConfig';
import { parseFileName } from '../utils/mediaUtils';
import { useLazyArtwork } from '../utils/artworkCache';
import MediaArtwork from '../components/common/MediaArtwork';
import FilterChip from '../components/common/FilterChip';

type FilterType = 
  | 'movies' | 'tvshows' | 'musicvideos' | 'courses' | 'anime' | 'tutorials'
  | '4k' | '1080p' | '720p'
  | 'favorites' | 'recent' | 'completed' | 'unwatched' | 'continue';

interface PillDef {
  type: FilterType;
  label: string;
  category: 'type' | 'resolution' | 'status';
}

const VISIBLE_PILLS: PillDef[] = [
  { type: 'movies', label: '🎬 Movies', category: 'type' },
  { type: 'tvshows', label: '📺 TV Shows', category: 'type' },
  { type: 'musicvideos', label: '🎵 Music', category: 'type' },
  { type: 'favorites', label: 'My Favorites', category: 'status' }
];

const MORE_PILLS: PillDef[] = [
  { type: 'anime', label: 'Anime', category: 'type' },
  { type: 'tutorials', label: 'Tutorials', category: 'type' },
  { type: '4k', label: '4K Resolution', category: 'resolution' },
  { type: '1080p', label: '1080p Full HD', category: 'resolution' },
  { type: '720p', label: '720p HD', category: 'resolution' },
  { type: 'continue', label: 'Continue Watching', category: 'status' },
  { type: 'completed', label: 'Completed Playbacks', category: 'status' },
  { type: 'unwatched', label: 'Unwatched Queue', category: 'status' }
];

// Netflix/Jellyfin style custom video card component
const SearchVideoCard = ({ item, onSelect }: { item: MediaItem; onSelect: (item: MediaItem) => void }) => {
  const playVideo = usePlayerStore((state) => state.playVideo);
  const toggleFavorite = useMediaStore((state) => state.toggleFavorite);
  const fetchLibrary = useMediaStore((state) => state.fetchLibrary);

  const { ref: cardRef, state: artState, handleError: handleArtError } = useLazyArtwork<HTMLDivElement>({
    profileId: item.profileId,
    id: item.id,
    filePath: item.filePath,
    role: 'landscape',
  });
  const localThumbnail = artState.src;

  const savedCurrentTime = item.watchHistory?.lastPosition || 0;
  const totalDuration = item.watchHistory?.duration || item.duration || 0;
  const progressRatio = totalDuration > 0
    ? Math.min(100, Math.max(0, (savedCurrentTime / totalDuration) * 100))
    : 0;
  const isCompleted = Boolean(item.watchHistory?.completed);

  let status = 'Play';
  if (isCompleted) {
    status = 'Completed';
  } else if (savedCurrentTime > 0) {
    status = 'In Progress';
  }

  const isFavorite = Boolean(item.favorites);

  const formatTime = (seconds: number) => {
    if (!seconds || seconds <= 0) return '00:00:00';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return [
      h.toString().padStart(2, '0'),
      m.toString().padStart(2, '0'),
      s.toString().padStart(2, '0')
    ].join(':');
  };

  const formatBytes = (bytes: number) => {
    if (!bytes || bytes <= 0) return '0 MB';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    if (i < 2) return `${(bytes / (k * k)).toFixed(1)} MB`;
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  // Parse title and details
  const parsed = parseFileName(item.title || item.fileName);
  const displayTitle = getCleanMediaDisplayTitle(item, false);
  const displayYear = parsed.year || item.year;
  const displayResolution = parsed.resolution || item.resolution;
  const displayLanguage = parsed.language;

  return (
    <div
      ref={cardRef}
      onClick={() => onSelect(item)}
      className="flex flex-col bg-app-card border border-app-card-border rounded-2xl overflow-hidden hover:bg-app-card-hover transition-all duration-300 hover:shadow-2xl hover:scale-[1.03] group relative cursor-pointer"
    >
      {/* Thumbnail Aspect Ratio Container */}
      <div className="relative aspect-video w-full bg-app-surface border-b border-app-border overflow-hidden shadow-inner">
        <MediaArtwork
          src={localThumbnail}
          title={item.title}
          fileName={item.fileName}
          mediaType={item.mediaType}
          type={item.type}
          year={item.year}
          resolution={item.resolution}
          className="w-full h-full"
          aspectRatio="fill"
          showBadges={false}
          onImageError={handleArtError}
        />

        {/* Hover Action Overlays */}
        <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] flex items-center justify-center gap-2.5 opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-20">
          {status === 'In Progress' ? (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  playVideo(item, [], { mode: 'resume' });
                }}
                className="p-3 bg-accent hover:opacity-90 text-white rounded-full transition-all active:scale-90 font-bold"
                title={`Resume from ${formatTime(savedCurrentTime)}`}
              >
                <Play className="w-4 h-4 fill-white ml-0.5" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  playVideo(item, [], { mode: 'beginning' });
                }}
                className="p-2.5 bg-app-surface hover:bg-app-card text-app-text rounded-full transition-all active:scale-90 font-bold"
                title="Play from Beginning"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                playVideo(item, [], { mode: status === 'Completed' ? 'beginning' : 'resume' });
              }}
              className="p-3 bg-accent hover:opacity-90 text-white rounded-full transition-all active:scale-90 font-bold"
              title={status === 'Completed' ? 'Watch Again' : 'Play'}
            >
              <Play className="w-4 h-4 fill-white ml-0.5" />
            </button>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              onSelect(item);
            }}
            className="p-2.5 bg-app-surface hover:bg-app-card text-app-text rounded-full transition-all active:scale-90"
            title="Video Details"
          >
            <Info className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={async (e) => {
              e.stopPropagation();
              await toggleFavorite(item.id);
              await fetchLibrary();
            }}
            className="p-2.5 bg-app-surface hover:bg-app-card text-app-text rounded-full transition-all active:scale-90"
            title={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
          >
            <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
          </button>
        </div>

        {/* Progress Bar */}
        {progressRatio > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-app-border z-10">
            <div 
              className={`h-full ${isCompleted ? 'bg-emerald-500' : 'bg-accent'}`} 
              style={{ width: `${progressRatio}%` }} 
            />
          </div>
        )}
      </div>

      {/* Info Content Section */}
      <div className="p-4 flex flex-col justify-between flex-1 min-h-[96px] space-y-2">
        <div className="space-y-1">
          <h4 className="font-extrabold text-sm text-app-text group-hover:text-accent transition-colors truncate" title={displayTitle}>
            {displayTitle}
          </h4>
          <p className="text-[10px] text-app-text-muted truncate" title={item.filePath}>
            {item.fileName || item.filePath}
          </p>
        </div>

        {/* Metadata Badges */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-app-text-muted font-bold">
          <span className="text-app-text-muted font-extrabold bg-app-surface px-1.5 py-0.5 rounded text-[8px] uppercase border border-app-border">
            {item.fileName ? item.fileName.split('.').pop()?.toUpperCase() : 'VIDEO'}
          </span>
          <span>•</span>
          <span>{formatTime(totalDuration)}</span>
          <span>•</span>
          <span>{formatBytes(item.fileSize)}</span>
          {(displayResolution || displayYear || displayLanguage) && <span>•</span>}
          {displayYear && (
            <span className="text-app-text-muted">{displayYear}</span>
          )}
          {displayResolution && (
            <span className="text-accent uppercase">{displayResolution}</span>
          )}
        </div>
      </div>
    </div>
  );
};

export default function Search() {
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = useMemo(() => getProfileConfig(activeProfile), [activeProfile]);
  const {missing}=useAvailability();
  const isStudyProfile = profileConfig.branding.type === 'education';

  const { mediaItems, fetchLibrary, setSelectedMediaItem } = useMediaStore();
  const [query, setQuery] = useState(()=>new URLSearchParams(location.hash.split('?')[1]).get('q')||'');
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [activeFilters, setActiveFilters] = useState<FilterType[]>([]);
  const [history, setHistory] = useState<{id:string; query:string}[]>([]);
  const submitted = useRef('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Dynamic Subject Filters extraction
  const dynamicSubjectFilters = useMemo(() => {
    const set = new Set<string>();

    mediaItems.forEach((item) => {
      if (item.genre) {
        item.genre.split(/[,/&]+/).forEach((g) => {
          const trimmed = g.trim();
          if (trimmed && trimmed.length > 1) set.add(trimmed);
        });
      }
      if (item.tags) {
        item.tags.forEach((vt) => {
          if (vt.tag?.name) {
            const trimmed = vt.tag.name.trim();
            if (trimmed) set.add(trimmed);
          }
        });
      }
    });

    if (set.size === 0) {
      ['Python', 'SQL', 'Excel', 'Power BI', 'React', 'Node.js', 'Java', 'Cloud', 'AI', 'Cyber Security'].forEach((s) => set.add(s));
    }

    return Array.from(set).map((s) => ({
      type: `subject:${s}` as FilterType,
      label: s,
      category: 'type' as const,
    }));
  }, [mediaItems]);

  // Primary visible pills for Study vs Entertainment
  const visiblePills = useMemo(() => {
    if (isStudyProfile) {
      return [
        { type: 'favorites' as FilterType, label: '⭐ Favorites', category: 'status' as const },
        { type: 'continue' as FilterType, label: '📖 Continue Learning', category: 'status' as const },
        { type: 'unwatched' as FilterType, label: '⭕ Not Started', category: 'status' as const },
        { type: 'completed' as FilterType, label: '✅ Completed', category: 'status' as const },
        ...dynamicSubjectFilters.slice(0, 6)
      ];
    }
    return VISIBLE_PILLS;
  }, [isStudyProfile, dynamicSubjectFilters]);

  // Secondary/More pills for Study vs Entertainment
  const morePills = useMemo(() => {
    if (isStudyProfile) {
      return [
        { type: 'recent' as FilterType, label: '📅 Recently Added', category: 'status' as const },
        { type: '4k' as FilterType, label: '4K Resolution', category: 'resolution' as const },
        { type: '1080p' as FilterType, label: '1080p Full HD', category: 'resolution' as const },
        { type: '720p' as FilterType, label: '720p HD', category: 'resolution' as const },
        ...dynamicSubjectFilters.slice(6)
      ];
    }
    return MORE_PILLS;
  }, [isStudyProfile, dynamicSubjectFilters]);

  const [universalResponse, setUniversalResponse] = useState<{
    didYouMean?: string; query: string; executionTimeMs: number;
  } | null>(null);

  useEffect(() => {
    document.title = 'LocalFlix - Search';
    return () => { document.title = 'LocalFlix'; };
  }, []);

  useEffect(() => {
    let active = true;
    void fetchLibrary();
    window.api?.getSearchHistory?.().then(items => {
      if (active && Array.isArray(items)) setHistory(items.slice(0, 10));
    }).catch(error => console.warn('Could not read search history', error));
    return () => { active = false; };
  }, [fetchLibrary, activeProfile?.id]);

  useEffect(() => {
    let active = true;
    submitted.current = '';
    setUniversalResponse(null);
    if (!query.trim()) return;
    const timer = window.setTimeout(() => {
      window.api?.universalSearch?.(query).then(result => {
        if (active && result) setUniversalResponse(result);
      }).catch(error => console.warn('Could not load search suggestions', error));
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, activeProfile?.id]);

  // Ctrl + K keyboard listener to focus search input
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, []);

  const addToHistory = async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed || submitted.current === trimmed) return;
    submitted.current = trimmed;
    try {
      const item = await window.api?.addSearchHistory?.({
        query: trimmed, count: searchResults.length,
        latencyMs: universalResponse?.query === trimmed ? universalResponse.executionTimeMs : undefined
      });
      if (item) setHistory(previous => [item, ...previous.filter(h => h.id !== item.id)].slice(0, 10));
      else submitted.current = '';
    } catch (error) {
      submitted.current = '';
      console.warn('Could not save search history', error);
    }
  };

  const removeFromHistory = async (id: string) => {
    try {
      if (await window.api?.deleteSearchHistoryItem?.(id)) {
        setHistory(previous => previous.filter(h => h.id !== id));
      }
    } catch (error) {
      console.warn('Could not remove search history item', error);
    }
  };

  const clearHistory = async () => {
    try {
      if (await window.api?.clearSearchHistory?.()) {
        setHistory([]);
        localStorage.removeItem('search_history');
      }
    } catch (error) {
      console.warn('Could not clear search history', error);
    }
  };

  const toggleFilter = (type: FilterType) => {
    setActiveFilters((prev) => 
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };


  // Instant filter and search matching
  const searchResults = useMemo(() => {
    let list = mediaItems.filter(v=>v.profileId===activeProfile?.id);

    // 1. Match Search Queries
    if (query.trim()) {
      const terms = query.toLowerCase().split(/\s+/);
      list = list.filter((item) => {
        const display = formatDisplayTitle(item.title, {
          fileName: item.fileName,
          year: item.year,
          kind: isStudyProfile ? 'study' : 'entertainment',
        }).toLowerCase();
        return terms.every((term) => {
          const matchTitle = item.title.toLowerCase().includes(term) || display.includes(term);
          const matchPath = item.filePath.toLowerCase().includes(term);
          const matchFolder = item.folder && item.folder.toLowerCase().includes(term);
          const matchCodec = item.codec && item.codec.toLowerCase().includes(term);
          const matchResolution = item.resolution && item.resolution.toLowerCase().includes(term);
          const matchGenres = item.genre && item.genre.toLowerCase().includes(term);
          
          return matchTitle || matchPath || matchFolder || matchCodec || matchResolution || matchGenres;
        });
      });
    }

    // 2. Apply Pill Filters
    if (activeFilters.length > 0) {
      list = list.filter((item) => {
        return activeFilters.every((filter) => {
          const path = item.filePath.toLowerCase();
          
          switch (filter) {
            // Category Folders check
            case 'movies':
              return category(item)==='MOVIE';
            case 'tvshows':
              return category(item)==='TV_SHOW';
            case 'musicvideos':
              return isMusic(item);
            case 'courses':
              return path.includes('courses') || path.includes('course');
            case 'anime':
              return path.includes('anime');
            case 'tutorials':
              return path.includes('tutorials') || path.includes('tutorial');

            // Resolution check
            case '4k':
              return item.resolution?.includes('3840') || item.resolution?.includes('2160');
            case '1080p':
              return item.resolution?.includes('1080');
            case '720p':
              return item.resolution?.includes('720');

            // Playback and watch states checks
            case 'favorites':
              return !!item.favorites;
            case 'completed':
              return item.watchHistory?.completed === true;
            case 'unwatched':
              return !item.watchHistory?.lastPosition&&!item.watchHistory?.completed;
            case 'continue':
              return !!missing&&!missing.has(item.id)&&resumable(item);
            case 'recent':
              {
                const added = item.createdAt ? new Date(item.createdAt).getTime() : 0;
                const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
                return added >= sevenDaysAgo;
              }
            default: {
              const filterStr = String(filter);
              if (filterStr.startsWith('subject:')) {
                const subject = filterStr.replace('subject:', '').toLowerCase();
                const matchGenre = item.genre?.toLowerCase().includes(subject);
                const matchTitle = item.title?.toLowerCase().includes(subject);
                const matchPath = item.filePath?.toLowerCase().includes(subject);
                const matchTag = item.tags?.some((vt) => vt.tag?.name.toLowerCase().includes(subject));
                return Boolean(matchGenre || matchTitle || matchPath || matchTag);
              }
              return true;
            }
          }
        });
      });
    }

    return list;
  }, [mediaItems, query, activeFilters, activeProfile?.id, missing, isStudyProfile]);

  return (
    <div className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text font-sans p-6 md:p-8 select-none">
      
      {/* Header Search Box */}
      <div className="w-full space-y-6">
        <div className="relative">
          <SearchIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-app-text-muted" />
          <input
            ref={inputRef}
            data-tour="search-input"
            type="text"
            placeholder={profileConfig.labels.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addToHistory(query);
            }}
            className="w-full bg-app-surface border border-app-border rounded-full py-3 pl-11 pr-12 text-xs text-app-text placeholder:text-app-text-muted focus:outline-none focus:border-accent transition-colors shadow-xl"
          />
          <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
            {query ? (
              <button
                onClick={() => setQuery('')}
                className="text-app-text-muted hover:text-app-text pointer-events-auto active:scale-90 transition-transform"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <kbd className="text-[9px] font-extrabold bg-app-surface border border-app-border text-app-text-muted px-1.5 py-0.5 rounded shadow-sm select-none">
                Ctrl + K
              </kbd>
            )}
          </div>
        </div>

        {universalResponse?.didYouMean && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-2 text-xs">
            <span className="text-emerald-300 font-medium">Did you mean:</span>
            <button
              onClick={() => setQuery(universalResponse.didYouMean ?? query)}
              className="text-white font-bold underline hover:text-emerald-400"
            >
              {universalResponse.didYouMean}
            </button>
          </div>
        )}

        {/* Filter Pills list */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-app-text-muted uppercase tracking-widest">
              {isStudyProfile ? 'Filter Courses & Lessons' : 'Filter Results'}
            </h4>
            <button
              onClick={() => setShowMoreFilters(!showMoreFilters)}
              className="text-xs font-bold text-app-text-muted hover:text-app-text flex items-center gap-1 transition-colors"
            >
              <span>{showMoreFilters ? 'Less Filters' : 'More Filters'}</span>
              {showMoreFilters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
          
          <div className="flex flex-wrap gap-2">
            {/* Clear All / All Pills */}
            <FilterChip
              label="All"
              active={activeFilters.length === 0}
              onClick={() => setActiveFilters([])}
            />

            {visiblePills.map((pill) => (
              <FilterChip
                key={pill.type}
                label={pill.label}
                active={activeFilters.includes(pill.type)}
                onClick={() => toggleFilter(pill.type)}
              />
            ))}
          </div>

          {/* More Filters Panel */}
          {showMoreFilters && (
            <div className="p-4 bg-[#121212]/60 border border-zinc-850 rounded-2xl animate-fade-in space-y-2">
              <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest block mb-2">
                {isStudyProfile ? 'Learning Parameters & Formats' : 'Additional Parameters'}
              </span>
              <div className="flex flex-wrap gap-2">
                {morePills.map((pill) => (
                  <FilterChip
                    key={pill.type}
                    label={pill.label}
                    active={activeFilters.includes(pill.type)}
                    onClick={() => toggleFilter(pill.type)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Search history dropdown under search input */}
        {!query && history.length > 0 && (
          <div className="bg-app-surface/40 border border-app-border rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-app-text-muted uppercase tracking-wider">Recent Searches</span>
              <button 
                onClick={clearHistory}
                className="text-app-text-muted hover:text-red-500 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear History
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {history.map(({id, query: term}) => (
                <div
                  key={id}
                  className="bg-app-card border border-app-card-border rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs text-app-text hover:border-app-border transition-colors"
                >
                  <button 
                    onClick={() => setQuery(term)}
                    className="flex items-center gap-1.5 font-medium hover:text-accent"
                  >
                    <Clock className="w-3.5 h-3.5 text-app-text-muted" />
                    {term}
                  </button>
                  <button 
                    onClick={() => removeFromHistory(id)}
                    className="text-app-text-muted hover:text-app-text p-0.5 rounded-full hover:bg-app-surface"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Results grid list */}
        <div className="pt-8 space-y-6">
          <div className="flex items-center justify-between pb-2 border-b border-app-border">
            <h3 className="text-xl font-extrabold tracking-tight text-app-text font-outfit">
              {query || activeFilters.length > 0 
                ? 'Search Results' 
                : isStudyProfile ? 'Explore Courses' : 'Explore Library'}{' '}
              <span className="text-sm font-semibold text-app-text-muted ml-1.5">
                ({searchResults.length} {searchResults.length === 1 ? 'Result' : 'Results'})
              </span>
            </h3>
          </div>

          {searchResults.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-app-text-muted text-center border border-dashed border-app-border rounded-3xl">
              <ShieldAlert className="w-12 h-12 stroke-1 text-app-text-muted mb-4 animate-pulse" />
              <p className="font-semibold text-app-text">No matching files cataloged</p>
              <p className="text-xs max-w-sm mt-1 text-app-text-muted">Try refining search parameters or clearing active filter pills to display matching results.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-6 pb-12">
              {searchResults.map((item) => (
                <SearchVideoCard
                  key={item.id}
                  item={item}
                  onSelect={setSelectedMediaItem}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
