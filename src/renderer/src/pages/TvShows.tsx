import { category } from '../../../shared/catalog';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Tv, Search, X, FolderOpen, Layers, LayoutGrid } from 'lucide-react';
import { useMediaStore, type MediaItem } from '../stores/useMediaStore';
import { useProfileStore } from '../stores/useProfileStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useAvailability } from '../hooks/useAvailability';
import MediaCard from '../components/MediaCard';
import SeriesCard from '../components/tv/SeriesCard';
import SeriesDetailsView from '../components/tv/SeriesDetailsView';
import EmptyState from '../components/common/EmptyState';
import CustomSelect, { SelectOption } from '../components/common/CustomSelect';
import { usePersistentSort } from '../hooks/usePersistentSort';
import {
  buildTvSeriesCatalog,
  filterAndSortTvSeries,
  findBestEpisodeMatchForQuery,
  getDefaultSeasonNumber,
  getTvSessionState,
  getTvViewMode,
  resolveEpisodeResolution,
  setTvViewMode,
  updateTvSessionState,
  type TVSeries,
  type TvSortOption,
  type TvViewMode,
} from '../utils/tvSeriesCatalog';

export default function TvShows() {
  const navigate = useNavigate();
  const { seriesId: routeSeriesId } = useParams<{ seriesId?: string }>();
  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileId = activeProfile?.id || '';
  const { mediaItems, fetchLibrary, toggleFavorite } = useMediaStore();
  const playVideo = usePlayerStore((state) => state.playVideo);
  const { missing } = useAvailability();
  const missingIds = useMemo(() => missing ?? new Set<string>(), [missing]);

  const initialSession = getTvSessionState(profileId);
  const [viewMode, setViewModeState] = useState<TvViewMode>(() => getTvViewMode(profileId));
  const [searchQuery, setSearchQueryState] = useState(initialSession.searchQuery);
  const [selectedGenre, setSelectedGenreState] = useState(initialSession.selectedGenre);
  const [selectedResolution, setSelectedResolutionState] = useState(
    initialSession.selectedResolution
  );
  const [, bumpSeasonVersion] = useState(0);

  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const restoredScrollProfileRef = useRef<string | null>(null);

  const { sortOption: sortBy, setSortOption: setSortBy } = usePersistentSort<TvSortOption>(
    'tvshows',
    'name',
    true,
    activeProfile
  );

  const sortOptions: SelectOption<TvSortOption>[] = useMemo(
    () => [
      { value: 'name', label: 'Sort: Alphabetical' },
      { value: 'recent', label: 'Sort: Recently Added' },
      { value: 'watched', label: 'Sort: Last Watched' },
      { value: 'size', label: 'Sort: File Size' },
    ],
    []
  );

  // Sync profile-scoped preferences/session state when switching profiles
  useEffect(() => {
    const sess = getTvSessionState(profileId);
    setViewModeState(getTvViewMode(profileId));
    setSearchQueryState(sess.searchQuery);
    setSelectedGenreState(sess.selectedGenre);
    setSelectedResolutionState(sess.selectedResolution);
    restoredScrollProfileRef.current = null;
  }, [profileId]);

  useEffect(() => {
    fetchLibrary();
  }, [fetchLibrary]);

  const setViewMode = (mode: TvViewMode) => {
    setViewModeState(mode);
    setTvViewMode(profileId, mode);
  };

  const setSearchQuery = (val: string) => {
    setSearchQueryState(val);
    updateTvSessionState(profileId, { searchQuery: val });
  };

  const setSelectedGenre = (val: string) => {
    setSelectedGenreState(val);
    updateTvSessionState(profileId, { selectedGenre: val });
  };

  const setSelectedResolution = (val: string) => {
    setSelectedResolutionState(val);
    updateTvSessionState(profileId, { selectedResolution: val });
  };

  // Filter ONLY Entertainment TV Shows (Study/Movies/Music remain completely isolated)
  const tvItems = useMemo(() => {
    return mediaItems.filter(
      (m) =>
        activeProfile?.kind !== 'study' &&
        m.profileId === activeProfile?.id &&
        category(m) === 'TV_SHOW'
    );
  }, [mediaItems, activeProfile]);

  // Memoized virtual series catalog (O(N log N), zero DB queries, zero FFmpeg)
  const catalog = useMemo(
    () => buildTvSeriesCatalog(tvItems, profileId, missingIds),
    [tvItems, profileId, missingIds]
  );

  // Unique genres & resolutions across TV catalog (falling back to filename resolution when DB field empty)
  const uniqueGenres = useMemo(() => {
    const set = new Set<string>();
    tvItems.forEach((m) => {
      if (m.genre) {
        m.genre.split(',').forEach((g) => {
          const trimmed = g.trim();
          if (trimmed) set.add(trimmed);
        });
      }
    });
    return ['All', ...Array.from(set).sort()];
  }, [tvItems]);

  const uniqueResolutions = useMemo(() => {
    const set = new Set<string>();
    tvItems.forEach((m) => {
      const res = resolveEpisodeResolution(m);
      if (res) set.add(res);
    });
    const order = ['8K', '4K', '2160P', '1080P', '720P', '480P', '360P'];
    return [
      'All',
      ...Array.from(set).sort((a, b) => {
        const ia = order.indexOf(a);
        const ib = order.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
      }),
    ];
  }, [tvItems]);

  // Filtered Series (for Series View)
  const filteredSeries = useMemo(
    () =>
      filterAndSortTvSeries(catalog.series, {
        searchQuery,
        selectedGenre,
        selectedResolution,
        sortBy,
      }),
    [catalog.series, searchQuery, selectedGenre, selectedResolution, sortBy]
  );

  // Filtered unclassified episodes (always accessible if parsing failed)
  const filteredUnclassified = useMemo(() => {
    let result = catalog.unclassified;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) || (m.fileName && m.fileName.toLowerCase().includes(q))
      );
    }
    if (selectedGenre !== 'All') {
      result = result.filter(
        (m) => m.genre && m.genre.toLowerCase().includes(selectedGenre.toLowerCase())
      );
    }
    if (selectedResolution !== 'All') {
      result = result.filter(
        (m) => resolveEpisodeResolution(m) === selectedResolution.toUpperCase()
      );
    }
    return result;
  }, [catalog.unclassified, searchQuery, selectedGenre, selectedResolution]);

  // Filtered Individual Episodes (preserves original Episodes View behavior)
  const filteredEpisodes = useMemo(() => {
    let result = [...tvItems];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) || (m.fileName && m.fileName.toLowerCase().includes(q))
      );
    }

    if (selectedGenre !== 'All') {
      result = result.filter(
        (m) => m.genre && m.genre.toLowerCase().includes(selectedGenre.toLowerCase())
      );
    }

    if (selectedResolution !== 'All') {
      result = result.filter(
        (m) => resolveEpisodeResolution(m) === selectedResolution.toUpperCase()
      );
    }

    if (sortBy === 'name') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'recent') {
      result.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });
    } else if (sortBy === 'watched') {
      result.sort((a, b) => {
        const dateA = a.watchHistory?.lastWatched
          ? new Date(a.watchHistory.lastWatched).getTime()
          : 0;
        const dateB = b.watchHistory?.lastWatched
          ? new Date(b.watchHistory.lastWatched).getTime()
          : 0;
        return dateB - dateA;
      });
    } else if (sortBy === 'size') {
      result.sort((a, b) => (b.fileSize || 0) - (a.fileSize || 0));
    }

    return result;
  }, [tvItems, searchQuery, selectedGenre, selectedResolution, sortBy]);

  // Resolve active series when on /tv/:seriesId
  const decodedSeriesId = routeSeriesId ? decodeURIComponent(routeSeriesId) : undefined;
  const activeSeries = useMemo(
    () =>
      routeSeriesId || decodedSeriesId
        ? catalog.series.find(
            (s) =>
              s.seriesKey === decodedSeriesId ||
              s.seriesKey === routeSeriesId ||
              s.id === routeSeriesId ||
              s.id === decodedSeriesId
          )
        : undefined,
    [routeSeriesId, decodedSeriesId, catalog.series]
  );

  // Restore grid scroll position when returning from Series Details view
  useEffect(() => {
    if (decodedSeriesId) return;
    const el = gridScrollRef.current;
    if (!el || restoredScrollProfileRef.current === `${profileId}:${viewMode}`) return;
    restoredScrollProfileRef.current = `${profileId}:${viewMode}`;
    const saved = getTvSessionState(profileId).gridScrollTop;
    if (saved > 0) el.scrollTop = saved;
  }, [decodedSeriesId, profileId, viewMode]);

  const handleOpenSeries = (series: TVSeries) => {
    const sess = getTvSessionState(profileId);
    const matchedEp = searchQuery.trim()
      ? findBestEpisodeMatchForQuery(series, searchQuery)
      : undefined;
    if (matchedEp) {
      sess.selectedSeasonBySeriesId[series.id] = matchedEp.seasonNumber;
      sess.highlightVideoIdBySeriesId[series.id] = matchedEp.videoId;
    } else {
      sess.highlightVideoIdBySeriesId[series.id] = undefined;
    }
    navigate(`/tv/${encodeURIComponent(series.seriesKey)}`);
  };

  const handlePlayEpisode = (video: MediaItem, mode: 'resume' | 'beginning' = 'resume') => {
    // Pass empty explicitQueue so usePlayerStore uses resolvePlaybackContext -> exact same series queue
    playVideo(video, [], { mode });
  };

  const handlePlaySeriesResume = (series: TVSeries) => {
    const target = series.resumeEpisode;
    if (!target || !target.available) return;
    handlePlayEpisode(target.video, series.isCompleted ? 'beginning' : 'resume');
  };

  // Render Series Details View inside existing /tv navigation shell
  if (decodedSeriesId) {
    if (activeSeries) {
      const sess = getTvSessionState(profileId);
      const selectedSeason = getDefaultSeasonNumber(
        activeSeries,
        sess.selectedSeasonBySeriesId[activeSeries.id]
      );
      return (
        <SeriesDetailsView
          series={activeSeries}
          selectedSeasonNumber={selectedSeason}
          highlightVideoId={sess.highlightVideoIdBySeriesId[activeSeries.id]}
          initialScrollTop={sess.detailScrollBySeriesId[activeSeries.id] ?? 0}
          onScrollChange={(scrollTop) => {
            getTvSessionState(profileId).detailScrollBySeriesId[activeSeries.id] = scrollTop;
          }}
          onSeasonChange={(seasonNumber) => {
            const cur = getTvSessionState(profileId);
            cur.selectedSeasonBySeriesId[activeSeries.id] = seasonNumber;
            cur.detailScrollBySeriesId[activeSeries.id] = 0;
            cur.highlightVideoIdBySeriesId[activeSeries.id] = undefined;
            bumpSeasonVersion((n) => n + 1);
          }}
          onBack={() => navigate('/tv')}
          onPlayEpisode={handlePlayEpisode}
          onToggleFavorite={(videoId) => {
            void toggleFavorite(videoId);
          }}
        />
      );
    }

    // Fallback when route series ID does not exist (e.g., profile switch or deleted folder)
    if (tvItems.length > 0) {
      return (
        <div className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text p-8 select-none">
          <div className="flex flex-col items-center justify-center border border-dashed border-app-border rounded-3xl py-20 text-app-text-muted bg-app-surface/20">
            <p className="text-sm font-bold text-app-text">Series not found in current profile</p>
            <button
              type="button"
              onClick={() => navigate('/tv')}
              className="mt-3 text-xs font-bold text-accent hover:underline"
            >
              Back to TV Shows
            </button>
          </div>
        </div>
      );
    }
  }

  const isFiltered =
    Boolean(searchQuery.trim()) || selectedGenre !== 'All' || selectedResolution !== 'All';
  const filteredSeriesEpCount = filteredSeries.reduce((sum, s) => sum + s.episodeCount, 0);
  const subtitleText =
    viewMode === 'series'
      ? isFiltered
        ? `Browse your cataloged series and episodes (${filteredSeries.length} of ${catalog.stats.totalSeries} Series • ${filteredSeriesEpCount + filteredUnclassified.length} of ${catalog.stats.totalRecords} Episodes)`
        : `Browse your cataloged series and episodes (${catalog.stats.totalSeries} Series • ${catalog.stats.totalRecords} Episodes)`
      : `Browse your cataloged series and episodes (${filteredEpisodes.length} of ${tvItems.length} episodes)`;

  const hasResults =
    viewMode === 'series'
      ? filteredSeries.length > 0 || filteredUnclassified.length > 0
      : filteredEpisodes.length > 0;

  return (
    <div
      ref={gridScrollRef}
      onScroll={(e) => {
        updateTvSessionState(profileId, { gridScrollTop: e.currentTarget.scrollTop });
      }}
      className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text p-8 animate-fade-in select-none"
    >
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600/10 p-3 rounded-2xl text-blue-500">
            <Tv className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold font-outfit tracking-tight">TV Shows</h1>
            <p className="text-sm text-app-text-muted mt-1">{subtitleText}</p>
          </div>
        </div>

        <button
          onClick={() => navigate('/library')}
          className="bg-app-surface hover:bg-app-card border border-app-border text-app-text px-4 py-2 rounded-2xl text-xs font-bold transition-all flex items-center gap-2"
        >
          <FolderOpen className="w-4 h-4 text-app-text-muted" />
          Manage Folders
        </button>
      </div>

      {/* Filter, Search, Sort and View Selector Bar */}
      {tvItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 bg-app-surface p-4 rounded-2xl border border-app-border justify-between mb-8">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-app-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search TV shows & episodes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-app-card border border-app-card-border rounded-xl pl-9 pr-8 py-1.5 text-xs text-app-text placeholder:text-app-text-muted focus:outline-none focus:border-accent font-semibold"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-app-text-muted hover:text-app-text"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Genre Filter */}
            {uniqueGenres.length > 1 && (
              <CustomSelect
                options={uniqueGenres.map((g) => ({ value: g, label: `Genre: ${g}` }))}
                value={selectedGenre}
                onChange={setSelectedGenre}
              />
            )}

            {/* Resolution Filter */}
            {uniqueResolutions.length > 1 && (
              <CustomSelect
                options={uniqueResolutions.map((r) => ({ value: r, label: `Res: ${r}` }))}
                value={selectedResolution}
                onChange={setSelectedResolution}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Compact Series / Episodes View Selector */}
            <div
              role="group"
              aria-label="TV Shows view mode"
              className="inline-flex items-center bg-app-card border border-app-card-border rounded-xl p-0.5"
            >
              <button
                type="button"
                data-testid="tv-view-series"
                aria-pressed={viewMode === 'series'}
                onClick={() => setViewMode('series')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-accent ${
                  viewMode === 'series'
                    ? 'bg-accent text-white'
                    : 'text-app-text-muted hover:text-app-text'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Series
              </button>
              <button
                type="button"
                data-testid="tv-view-episodes"
                aria-pressed={viewMode === 'episodes'}
                onClick={() => setViewMode('episodes')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-accent ${
                  viewMode === 'episodes'
                    ? 'bg-accent text-white'
                    : 'text-app-text-muted hover:text-app-text'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Episodes
              </button>
            </div>

            {/* Sort Select */}
            <CustomSelect
              options={sortOptions}
              value={sortBy}
              onChange={(val) => setSortBy(val as TvSortOption)}
              align="right"
            />
          </div>
        </div>
      )}

      {/* Content Grid */}
      {tvItems.length === 0 ? (
        <EmptyState type="library" onAction={() => navigate('/library')} />
      ) : !hasResults ? (
        <div className="flex flex-col items-center justify-center border border-dashed border-app-border rounded-3xl py-20 text-app-text-muted bg-app-surface/20">
          <p className="text-sm font-bold text-app-text">No TV shows match your active filters</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedGenre('All');
              setSelectedResolution('All');
            }}
            className="mt-3 text-xs font-bold text-accent hover:underline"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'series' ? (
        <div className="space-y-8 pb-8">
          {filteredSeries.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
              {filteredSeries.map((series) => (
                <SeriesCard
                  key={series.id}
                  series={series}
                  onOpen={handleOpenSeries}
                  onPlayResume={handlePlaySeriesResume}
                />
              ))}
            </div>
          )}

          {filteredUnclassified.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-app-text-muted uppercase tracking-wider">
                Other Episodes ({filteredUnclassified.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
                {filteredUnclassified.map((show) => (
                  <MediaCard key={show.id} item={show} onSelect={(item) => playVideo(item)} />
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5 pb-8">
          {filteredEpisodes.map((show) => (
            <MediaCard key={show.id} item={show} onSelect={(item) => playVideo(item)} />
          ))}
        </div>
      )}
    </div>
  );
}
