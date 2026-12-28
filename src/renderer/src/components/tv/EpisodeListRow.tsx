import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Heart,
  Layers,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { MediaItem } from '../../stores/useMediaStore';
import { useLazyArtwork } from '../../utils/artworkCache';
import { formatDuration } from '../../utils/mediaUtils';
import { resolveEpisodeResolution, type TVEpisode } from '../../utils/tvSeriesCatalog';
import MediaArtwork from '../common/MediaArtwork';
import ContextMenu, { type ContextMenuItem } from '../ContextMenu';

interface EpisodeListRowProps {
  episode: TVEpisode;
  highlighted?: boolean;
  onPlay: (video: MediaItem, mode?: 'resume' | 'beginning') => void;
  onToggleFavorite: (videoId: string) => void;
}

export default function EpisodeListRow({
  episode,
  highlighted = false,
  onPlay,
  onToggleFavorite,
}: EpisodeListRowProps) {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  const {
    ref: rowRef,
    state: artState,
    handleError: handleArtError,
  } = useLazyArtwork<HTMLDivElement>({
    profileId: episode.video.profileId,
    id: episode.video.id,
    filePath: episode.video.filePath,
    role: 'episode',
    unavailable: !episode.available,
    rootMargin: '120px',
  });

  const durLabel = episode.duration > 0 ? formatDuration(episode.duration) : '';
  const roundedProgress = Math.round(episode.progress);
  const isResumable = !episode.completed && episode.resumePosition > 0 && roundedProgress > 0;
  const isFavorite = Boolean(episode.video.favorites);
  const hasMultipleVersions = episode.versions.length > 1;

  const actionLabel = !episode.available
    ? 'Unavailable'
    : episode.completed
      ? 'Watch Again'
      : isResumable
        ? 'Resume'
        : 'Play';

  const gapText =
    episode.gapBefore && episode.gapBefore.length > 0
      ? episode.gapBefore.length === 1
        ? `Episode ${episode.gapBefore[0]} not in library`
        : `Episodes ${episode.gapBefore[0]}–${episode.gapBefore[episode.gapBefore.length - 1]} not in library`
      : null;

  const menuItems: ContextMenuItem[] = [
    {
      label: episode.completed ? 'Watch Again' : isResumable ? 'Resume Episode' : 'Play Episode',
      icon: <Play className="w-3.5 h-3.5" />,
      onClick: () => {
        if (episode.available) onPlay(episode.video, 'resume');
      },
    },
    {
      label: 'Play from Beginning',
      icon: <RotateCcw className="w-3.5 h-3.5" />,
      onClick: () => {
        if (episode.available) onPlay(episode.video, 'beginning');
      },
    },
    {
      label: isFavorite ? 'Remove Favorite' : 'Add to Favorites',
      icon: <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />,
      onClick: () => onToggleFavorite(episode.video.id),
    },
    {
      label: 'Copy Filename',
      icon: <Copy className="w-3.5 h-3.5" />,
      onClick: () => {
        void navigator.clipboard?.writeText(episode.video.fileName).catch(() => undefined);
      },
    },
  ];

  if (hasMultipleVersions) {
    menuItems.push({
      label: `Play Version (${episode.versions.length})`,
      icon: <Layers className="w-3.5 h-3.5" />,
      subMenu: episode.versions.map((ver) => {
        const res = resolveEpisodeResolution(ver) || ver.fileName.split('.').pop()?.toUpperCase() || 'FILE';
        return {
          label: `${res} — ${ver.fileName.length > 28 ? `${ver.fileName.slice(0, 26)}…` : ver.fileName}`,
          onClick: () => onPlay(ver, 'resume'),
        };
      }),
    });
  }

  return (
    <div ref={rowRef} data-testid="tv-episode-row" data-episode-code={episode.code}>
      {gapText && (
        <div className="mb-2 px-3 py-1 rounded-lg bg-app-surface/60 border border-dashed border-app-border text-[11px] text-app-text-muted font-medium">
          {gapText}
        </div>
      )}

      <div
        role="button"
        tabIndex={episode.available ? 0 : -1}
        title={episode.video.fileName}
        onClick={() => {
          if (episode.available) onPlay(episode.video, 'resume');
        }}
        onKeyDown={(e) => {
          if (episode.available && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onPlay(episode.video, 'resume');
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setContextMenu({ x: e.clientX, y: e.clientY });
        }}
        className={`flex items-center gap-4 p-3 rounded-2xl border transition-all duration-150 group ${
          highlighted
            ? 'bg-app-surface border-accent ring-2 ring-accent/40'
            : 'bg-app-card border-app-card-border hover:bg-app-surface hover:border-app-border-hover'
        } ${episode.available ? 'cursor-pointer' : 'opacity-65 cursor-default'} focus:outline-none focus:ring-2 focus:ring-accent`}
      >
        {/* Horizontal 16:9 Episode Thumbnail */}
        <div className="relative w-32 sm:w-44 aspect-video shrink-0 rounded-xl overflow-hidden bg-zinc-950 border border-app-border">
          <MediaArtwork
            src={artState.src}
            title={episode.title}
            fileName={episode.video.fileName}
            mediaType="TV_SHOW"
            type="EPISODE"
            className="w-full h-full"
            aspectRatio="fill"
            compact
            showBadges={false}
            onImageError={handleArtError}
          />
          {!episode.available && (
            <div className="absolute top-1.5 left-1.5 bg-zinc-950/90 text-amber-400 border border-amber-500/40 rounded px-1.5 py-0.5 text-[9px] font-bold flex items-center gap-1">
              <AlertTriangle className="w-2.5 h-2.5" />
              Missing
            </div>
          )}
          {episode.completed ? (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-500" />
          ) : isResumable ? (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-zinc-800">
              <div
                className="h-full bg-accent"
                style={{ width: `${Math.min(100, Math.max(0, episode.progress))}%` }}
              />
            </div>
          ) : null}
        </div>

        {/* Episode Metadata */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-sm text-app-text truncate">{episode.title}</span>
            {episode.completed && (
              <span className="shrink-0 bg-emerald-600/15 text-emerald-400 border border-emerald-500/30 rounded px-1.5 py-0.5 text-[10px] font-bold flex items-center gap-1">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
                Watched
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-app-text-muted font-medium">
            <span className="font-semibold text-app-text-secondary">{episode.code}</span>
            {durLabel && (
              <>
                <span>•</span>
                <span>{durLabel}</span>
              </>
            )}
            {episode.resolution && (
              <>
                <span>•</span>
                <span className="bg-app-bg border border-app-border px-1.5 py-0.2 rounded text-[10px] font-bold uppercase text-app-text-secondary">
                  {episode.resolution}
                </span>
              </>
            )}
            {hasMultipleVersions && (
              <>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-400">
                  <Layers className="w-3 h-3" />
                  {episode.versions.length} versions
                </span>
              </>
            )}
          </div>

          {isResumable && (
            <div className="flex items-center gap-2 pt-0.5">
              <div className="w-28 max-w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full"
                  style={{ width: `${Math.min(100, Math.max(0, episode.progress))}%` }}
                />
              </div>
              <span className="text-[11px] font-semibold text-accent">
                Progress {roundedProgress}%
              </span>
            </div>
          )}
        </div>

        {/* Play / Resume Button */}
        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            disabled={!episode.available}
            onClick={(e) => {
              e.stopPropagation();
              if (episode.available) onPlay(episode.video, 'resume');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 ${
              !episode.available
                ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                : isResumable
                  ? 'bg-accent hover:bg-accent-hover text-white shadow-md shadow-accent/20'
                  : 'bg-app-surface hover:bg-accent border border-app-border hover:border-accent text-app-text hover:text-white'
            }`}
          >
            <Play className="w-3 h-3 fill-current" />
            <span className="hidden sm:inline">{actionLabel}</span>
          </button>
        </div>
      </div>

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={menuItems}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
}
