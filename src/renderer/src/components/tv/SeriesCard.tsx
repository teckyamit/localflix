import { useState } from 'react';
import { Check, Info, Play, Tv } from 'lucide-react';
import { useLazyArtwork } from '../../utils/artworkCache';
import {
  formatSeriesMetaLabel,
  formatSeriesResumeLabel,
  type TVSeries,
} from '../../utils/tvSeriesCatalog';
import MediaArtwork from '../common/MediaArtwork';

interface SeriesCardProps {
  series: TVSeries;
  onOpen: (series: TVSeries) => void;
  onPlayResume: (series: TVSeries) => void;
}

export default function SeriesCard({ series, onOpen, onPlayResume }: SeriesCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  const {
    ref: cardRef,
    state: artState,
    handleError: handleArtError,
  } = useLazyArtwork<HTMLDivElement>({
    profileId: series.profileId,
    id: series.thumbnailItem.id,
    filePath: series.thumbnailItem.filePath,
    role: 'poster',
    rootMargin: '96px',
  });

  const metaLabel = formatSeriesMetaLabel(series);
  const resumeLabel = formatSeriesResumeLabel(series);
  const pct = Math.min(100, Math.max(0, series.progress));
  const actionLabel =
    series.resumeAction === 'resume'
      ? 'RESUME'
      : series.resumeAction === 'next'
        ? 'NEXT'
        : series.resumeAction === 'rewatch'
          ? 'REWATCH'
          : 'PLAY';

  return (
    <div
      ref={cardRef}
      data-testid="tv-series-card"
      data-series-key={series.seriesKey}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(series)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(series);
        }
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="relative flex-none w-40 sm:w-44 h-60 sm:h-64 rounded-2xl overflow-hidden group cursor-pointer border bg-app-card text-app-text border-app-card-border hover:scale-105 hover:border-app-border-hover hover:shadow-xl transition-all duration-300 select-none shadow-md focus:outline-none focus:ring-2 focus:ring-accent"
    >
      <MediaArtwork
        src={artState.src}
        title={series.title}
        fileName={series.thumbnailItem.fileName}
        mediaType="TV_SHOW"
        type="EPISODE"
        className="absolute inset-0 w-full h-full"
        aspectRatio="fill"
        showBadges={false}
        onImageError={handleArtError}
      />

      {/* Top Left Series Status Badge */}
      <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
        {series.isCompleted ? (
          <span className="bg-emerald-600 text-white font-extrabold text-[8px] px-2 py-0.5 rounded uppercase tracking-wider shadow-md flex items-center gap-1">
            <Check className="w-2.5 h-2.5 stroke-[3]" />
            WATCHED
          </span>
        ) : series.watchedEpisodeCount > 0 ? (
          <span className="bg-accent text-white font-extrabold text-[8px] px-2 py-0.5 rounded uppercase tracking-wider shadow-md">
            {series.watchedEpisodeCount}/{series.episodeCount}
          </span>
        ) : null}
      </div>

      {/* Top Right Series Badge (no single-episode codec/resolution) */}
      <div className="absolute top-2.5 right-2.5 z-10 pointer-events-none">
        <span className="text-[9px] font-extrabold tracking-wider bg-app-surface/90 text-app-text-muted border border-app-border px-1.5 py-0.5 rounded uppercase shadow-md flex items-center gap-1">
          <Tv className="w-2.5 h-2.5" />
          {series.seasonCount}S
        </span>
      </div>

      {/* Static State Overlay */}
      <div className="absolute bottom-3 left-0 right-0 px-3 z-10 flex flex-col items-start text-left pointer-events-none group-hover:opacity-0 transition-opacity duration-300">
        <div
          className="absolute inset-0 -top-16 -bottom-3 -left-3 -right-3 -z-10"
          style={{
            background:
              'linear-gradient(to top, var(--card-gradient-from), var(--card-gradient-via), transparent)',
          }}
        />
        <h3
          className="font-bold text-xs sm:text-sm leading-snug text-app-text line-clamp-2"
          title={series.title}
        >
          {series.title}
        </h3>
        <span className="text-[10px] text-app-text-muted font-semibold mt-0.5 truncate max-w-full">
          {metaLabel}
        </span>
        <span className="text-[10px] font-bold text-accent mt-0.5 flex items-center gap-1 truncate max-w-full">
          <Play className="w-2.5 h-2.5 fill-current shrink-0" />
          <span className="truncate">{resumeLabel}</span>
        </span>
      </div>

      {/* Hover Overlay */}
      <div
        className="absolute inset-0 z-20 flex flex-col justify-between p-4 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-300 backdrop-blur-[2px]"
        style={{ backgroundColor: 'var(--card-hover-overlay)', color: 'var(--app-text)' }}
      >
        <div className="space-y-1.5">
          <h4 className="font-extrabold text-xs sm:text-sm text-app-text line-clamp-2 leading-tight">
            {series.title}
          </h4>
          <p className="text-[10px] font-bold text-app-text-muted">{metaLabel}</p>
          <p className="text-[10px] font-semibold text-app-text-muted">
            {series.watchedEpisodeCount} of {series.episodeCount} watched
          </p>
          {series.resumeEpisode && (
            <p className="text-[10px] font-bold text-accent truncate">{resumeLabel}</p>
          )}
        </div>

        <div className="flex items-center justify-between mt-auto gap-1.5">
          <button
            type="button"
            disabled={!series.resumeEpisode?.available}
            onClick={(e) => {
              e.stopPropagation();
              onPlayResume(series);
            }}
            className="flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-[#E50914] hover:bg-red-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-[10px] sm:text-xs shadow-lg shadow-red-600/25 active:scale-95 transition-all"
            title={resumeLabel}
          >
            <Play className="w-3 h-3 fill-white" />
            <span>{actionLabel}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(series);
            }}
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 active:scale-95 transition-all"
            title="View Seasons & Episodes"
            aria-label={`Open ${series.title} details`}
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom Series Completion Bar */}
      <div
        className={`absolute bottom-0 left-0 right-0 h-1 transition-all duration-300 z-30 ${
          series.isCompleted || isHovered
            ? 'bg-red-600 shadow-lg shadow-red-600/50'
            : pct > 0
              ? 'bg-red-600'
              : 'bg-zinc-800 group-hover:bg-red-600'
        }`}
        style={pct > 0 && !series.isCompleted ? { width: `${pct}%` } : undefined}
      />
    </div>
  );
}
