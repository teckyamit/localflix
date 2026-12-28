import { useEffect, useMemo, useRef } from 'react';
import { ArrowLeft, Check, Play, RotateCcw, Tv } from 'lucide-react';
import type { MediaItem } from '../../stores/useMediaStore';
import { useLazyArtwork } from '../../utils/artworkCache';
import {
  formatSeriesMetaLabel,
  type TVSeries,
} from '../../utils/tvSeriesCatalog';
import CustomSelect, { type SelectOption } from '../common/CustomSelect';
import MediaArtwork from '../common/MediaArtwork';
import EpisodeListRow from './EpisodeListRow';

interface SeriesDetailsViewProps {
  series: TVSeries;
  selectedSeasonNumber: number;
  highlightVideoId?: string;
  initialScrollTop: number;
  onScrollChange: (scrollTop: number) => void;
  onSeasonChange: (seasonNumber: number) => void;
  onBack: () => void;
  onPlayEpisode: (video: MediaItem, mode?: 'resume' | 'beginning') => void;
  onToggleFavorite: (videoId: string) => void;
}

export default function SeriesDetailsView({
  series,
  selectedSeasonNumber,
  highlightVideoId,
  initialScrollTop,
  onScrollChange,
  onSeasonChange,
  onBack,
  onPlayEpisode,
  onToggleFavorite,
}: SeriesDetailsViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const restoredForSeriesRef = useRef<string | null>(null);

  const {
    ref: posterRef,
    state: artState,
    handleError: handleArtError,
  } = useLazyArtwork<HTMLDivElement>({
    profileId: series.profileId,
    id: series.thumbnailItem.id,
    filePath: series.thumbnailItem.filePath,
    role: 'poster',
    eager: true,
  });

  // Restore scroll position when returning to the series details view
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || restoredForSeriesRef.current === series.id) return;
    restoredForSeriesRef.current = series.id;
    if (highlightVideoId) {
      const target = el.querySelector<HTMLElement>('[data-highlighted="true"]');
      if (target) {
        target.scrollIntoView({ block: 'center' });
        return;
      }
    }
    if (initialScrollTop > 0) {
      el.scrollTop = initialScrollTop;
    }
  }, [series.id, initialScrollTop, highlightVideoId]);

  const activeSeason = useMemo(
    () =>
      series.seasons.find((s) => s.seasonNumber === selectedSeasonNumber) ??
      series.seasons[0],
    [series.seasons, selectedSeasonNumber]
  );

  const seasonOptions: SelectOption<string>[] = useMemo(
    () =>
      series.seasons.map((s) => ({
        value: String(s.seasonNumber),
        label: `${s.displayName} — ${s.episodeCount} ${s.episodeCount === 1 ? 'Episode' : 'Episodes'}`,
      })),
    [series.seasons]
  );

  const lastWatchedEpisode = useMemo(() => {
    const watched = series.allEpisodes.filter((ep) => ep.lastWatchedAt);
    if (watched.length === 0) return undefined;
    return watched.sort(
      (a, b) =>
        new Date(b.lastWatchedAt || 0).getTime() - new Date(a.lastWatchedAt || 0).getTime()
    )[0];
  }, [series.allEpisodes]);

  const primaryCtaText = series.isCompleted
    ? 'Watch Again'
    : series.resumeAction === 'resume' && series.resumeEpisode
      ? `Resume ${series.resumeEpisode.code}`
      : series.resumeAction === 'next' && series.resumeEpisode
        ? `Play Next ${series.resumeEpisode.code}`
        : 'Start Watching';

  const handlePrimaryPlay = () => {
    const target = series.resumeEpisode;
    if (!target || !target.available) return;
    onPlayEpisode(target.video, series.isCompleted ? 'beginning' : 'resume');
  };

  return (
    <div
      ref={scrollContainerRef}
      onScroll={(e) => onScrollChange(e.currentTarget.scrollTop)}
      className="flex-1 bg-app-bg overflow-y-auto h-full text-app-text p-6 sm:p-8 animate-fade-in select-none"
    >
      {/* Back Breadcrumb */}
      <div className="flex items-center gap-2 mb-6 text-sm">
        <button
          type="button"
          onClick={onBack}
          data-testid="tv-series-back"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-app-surface hover:bg-app-card border border-app-border text-app-text font-bold text-xs transition-colors focus:outline-none focus:ring-2 focus:ring-accent"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          TV Shows
        </button>
        <span className="text-app-text-muted">/</span>
        <span className="font-bold text-app-text truncate">{series.title}</span>
      </div>

      {/* Compact Series Info Header (consistent with original UI, no oversized hero) */}
      <div className="bg-app-surface border border-app-border rounded-2xl p-5 mb-6 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
        <div
          ref={posterRef}
          className="w-28 sm:w-32 aspect-[2/3] shrink-0 rounded-xl overflow-hidden border border-app-card-border bg-zinc-950 shadow-md"
        >
          <MediaArtwork
            src={artState.src}
            title={series.title}
            fileName={series.thumbnailItem.fileName}
            mediaType="TV_SHOW"
            type="EPISODE"
            className="w-full h-full"
            aspectRatio="fill"
            showBadges={false}
            onImageError={handleArtError}
          />
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="bg-blue-600/10 p-2 rounded-xl text-blue-500">
              <Tv className="w-5 h-5" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold font-outfit tracking-tight truncate">
              {series.title}
            </h1>
            {series.isCompleted && (
              <span className="bg-emerald-600/15 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1">
                <Check className="w-3 h-3 stroke-[3]" />
                Series Completed
              </span>
            )}
          </div>

          <p className="text-sm text-app-text-muted font-medium">
            {formatSeriesMetaLabel(series)}
            {' • '}
            {series.watchedEpisodeCount} of {series.episodeCount} episodes watched
          </p>

          <div className="flex items-center gap-3 max-w-md">
            <div className="flex-1 h-2 bg-zinc-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  series.isCompleted ? 'bg-emerald-500' : 'bg-accent'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, series.progress))}%` }}
              />
            </div>
            <span className="text-xs font-bold text-app-text-secondary shrink-0">
              {Math.round(series.progress)}%
            </span>
          </div>

          {lastWatchedEpisode && (
            <p className="text-xs text-app-text-muted">
              Last watched: <span className="font-semibold text-app-text-secondary">{lastWatchedEpisode.code}</span>
              {lastWatchedEpisode.title !== `Episode ${lastWatchedEpisode.episodeNumber}`
                ? ` — ${lastWatchedEpisode.title}`
                : ''}
            </p>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!series.resumeEpisode?.available}
              onClick={handlePrimaryPlay}
              data-testid="tv-series-primary-cta"
              className="px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs shadow-lg shadow-accent/20 inline-flex items-center gap-2 active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-accent"
            >
              {series.isCompleted ? (
                <RotateCcw className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-white" />
              )}
              {primaryCtaText}
            </button>
          </div>
        </div>
      </div>

      {/* Season Selector Row */}
      {activeSeason && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-app-surface px-4 py-3 rounded-2xl border border-app-border mb-5">
          <div className="flex items-center gap-3">
            <CustomSelect
              ariaLabel="Select season"
              options={seasonOptions}
              value={String(activeSeason.seasonNumber)}
              onChange={(val) => onSeasonChange(parseInt(val, 10))}
              buttonClassName="min-w-[220px]"
            />
          </div>
          <span className="text-xs font-semibold text-app-text-muted">
            {activeSeason.displayName}: {activeSeason.watchedEpisodeCount} of{' '}
            {activeSeason.episodeCount} watched
          </span>
        </div>
      )}

      {/* Episode List for Selected Season */}
      {activeSeason ? (
        <div className="space-y-3 pb-8">
          {activeSeason.episodes.map((ep) => {
            const isHighlighted = Boolean(
              highlightVideoId && ep.versions.some((v) => v.id === highlightVideoId)
            );
            return (
              <div key={ep.id} data-highlighted={isHighlighted ? 'true' : undefined}>
                <EpisodeListRow
                  episode={ep}
                  highlighted={isHighlighted}
                  onPlay={onPlayEpisode}
                  onToggleFavorite={onToggleFavorite}
                />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="border border-dashed border-app-border rounded-3xl py-16 text-center text-sm text-app-text-muted">
          No episodes available for this series.
        </div>
      )}
    </div>
  );
}
