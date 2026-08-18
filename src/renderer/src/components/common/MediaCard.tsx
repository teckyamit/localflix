import React, { useState, useEffect, useMemo } from 'react';
import { Play, Info, Heart, Check, Tag } from 'lucide-react';
import { MediaItem, useMediaStore } from '../../stores/useMediaStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';
import { cleanMediaTitle, formatDuration, parseFileName } from '../../utils/mediaUtils';
import MediaArtwork from './MediaArtwork';

interface MediaCardProps {
  item: MediaItem;
  onSelect: (item: MediaItem) => void;
  isFocused?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (e: React.MouseEvent, item: MediaItem) => void;
  onContextMenu?: (e: React.MouseEvent, item: MediaItem) => void;
  onQuickTag?: (e: React.MouseEvent, item: MediaItem) => void;
}

export default function MediaCard({
  item,
  onSelect,
  isFocused = false,
  isSelected = false,
  onToggleSelect,
  onContextMenu,
  onQuickTag
}: MediaCardProps) {
  const playVideo = usePlayerStore((state: any) => state.playVideo);
  const toggleFavorite = useMediaStore((state: any) => state.toggleFavorite);
  const activeProfile = useProfileStore((state: any) => state.activeProfile);
  const profileConfig = useMemo(() => getProfileConfig(activeProfile), [activeProfile]);
  const isStudyProfile = profileConfig.branding.type === 'education';

  const [localThumbnail, setLocalThumbnail] = useState<string | null>(item.posterPath || null);
  const [isHovered, setIsHovered] = useState(false);

  // Auto-fetch or generate thumbnail if missing
  useEffect(() => {
    let isMounted = true;
    if (item.posterPath) {
      setLocalThumbnail(item.posterPath);
    } else if (item.id && item.filePath && window.api?.getThumbnail) {
      window.api.getThumbnail(item.id, item.filePath).then((thumbPath) => {
        if (isMounted && thumbPath) {
          setLocalThumbnail(thumbPath);
        }
      }).catch(() => { });
    }
    return () => {
      isMounted = false;
    };
  }, [item.id, item.filePath, item.posterPath]);

  // Calculate playback progress
  const savedCurrentTime = item.watchHistory?.lastPosition || 0;
  const totalDuration = item.watchHistory?.duration || item.duration || 0;
  const progressRatio = totalDuration > 0
    ? Math.min(100, Math.max(0, (savedCurrentTime / totalDuration) * 100))
    : 0;
  const remainingSeconds = totalDuration > 0 ? totalDuration - savedCurrentTime : 999999;

  const isWatched = totalDuration > 0 && (progressRatio >= 95 || remainingSeconds <= 60);
  const isFavorite = Boolean(item.favorites);

  // Clean title & metadata
  const displayTitle = cleanMediaTitle(item.title || item.fileName, isStudyProfile);
  const displayYear = item.year;
  const displayResolution = item.resolution;
  const displayLanguage = parseFileName(item.title || item.fileName).language;
  const displayDuration = formatDuration(totalDuration);

  // File extension badge text
  const extClean = item.fileName ? item.fileName.split('.').pop()?.toUpperCase() : (item.type || 'MP4');



  return (
    <div
      data-tour="video-card-first"
      onClick={() => onSelect(item)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onContextMenu={(e) => {
        if (onContextMenu) {
          e.preventDefault();
          onContextMenu(e, item);
        }
      }}
      className={`relative flex-none w-40 sm:w-44 h-60 sm:h-64 rounded-2xl overflow-hidden group cursor-pointer border bg-app-card text-app-text transition-all duration-300 select-none shadow-md ${isSelected
          ? 'ring-4 ring-accent border-accent scale-[1.02] shadow-xl shadow-accent bg-app-surface'
          : isFocused
            ? 'ring-3 ring-accent scale-105 shadow-xl shadow-accent border-app-border'
            : 'border-app-card-border hover:scale-105 hover:border-app-border-hover hover:shadow-xl'
        }`}
    >
      {/* Selection Checkbox Overlay (if onToggleSelect supplied) */}
      {onToggleSelect && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(e, item);
          }}
          className={`absolute top-2.5 left-2.5 z-30 w-6 h-6 rounded-lg flex items-center justify-center transition-all cursor-pointer shadow-md ${isSelected
              ? 'bg-accent text-white border border-accent scale-110'
              : 'bg-app-bg/80 text-transparent border border-app-border hover:border-app-text opacity-0 group-hover:opacity-100'
            }`}
          title={isSelected ? 'Deselect Item' : 'Select Item'}
        >
          <Check className={`w-3.5 h-3.5 stroke-[3] ${isSelected ? 'opacity-100' : 'opacity-0'}`} />
        </div>
      )}

      {/* Background Poster Thumbnail or Intelligent Branded Placeholder */}
      <MediaArtwork
        src={localThumbnail}
        title={item.title}
        fileName={item.fileName}
        mediaType={item.mediaType}
        type={item.type}
        year={item.year}
        resolution={item.resolution}
        className="absolute inset-0 w-full h-full"
        aspectRatio="fill"
        showBadges={false}
      />

      {/* Top Left Status Badge (if not showing checkbox) */}
      {!onToggleSelect && (
        <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
          {isWatched ? (
            <span className="bg-emerald-600 text-white font-extrabold text-[8px] px-2 py-0.5 rounded uppercase tracking-wider shadow-md flex items-center gap-1">
              <Check className="w-2.5 h-2.5 stroke-[3]" />
              WATCHED
            </span>
          ) : progressRatio > 0 ? (
            <span className="bg-accent text-white font-extrabold text-[8px] px-2 py-0.5 rounded uppercase tracking-wider shadow-md">
              {Math.round(progressRatio)}%
            </span>
          ) : null}
        </div>
      )}

      {/* Top Right File Extension Badge */}
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5 pointer-events-none">
        <span className="text-[9px] font-extrabold tracking-wider bg-app-surface/90 text-app-text-muted border border-app-border px-1.5 py-0.5 rounded uppercase shadow-md">
          {extClean}
        </span>
      </div>

      {/* Static State Overlay (hidden on hover) */}
      <div className="absolute bottom-3 left-0 right-0 px-3 z-10 flex flex-col items-start text-left pointer-events-none group-hover:opacity-0 transition-opacity duration-300">
        <div 
          className="absolute inset-0 -top-12 -bottom-3 -left-3 -right-3 -z-10" 
          style={{ background: 'linear-gradient(to top, var(--card-gradient-from), var(--card-gradient-via), transparent)' }}
        />
        <h3 className="font-bold text-xs sm:text-sm leading-snug text-app-text line-clamp-2" title={displayTitle}>
          {displayTitle}
        </h3>
        {displayYear && (
          <span className="text-[10px] text-app-text-muted font-semibold mt-0.5">{displayYear}</span>
        )}
        {item.tags && item.tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1 max-h-5 overflow-hidden">
            {item.tags.slice(0, 2).map((vt: any) => (
              <span
                key={vt.tag.id || vt.tag.name}
                className="text-[8px] font-extrabold px-1.5 py-0.5 rounded bg-accent-subtle border border-accent-subtle text-accent uppercase tracking-wider"
              >
                {vt.tag.name}
              </span>
            ))}
            {item.tags.length > 2 && (
              <span className="text-[8px] font-bold text-app-text-muted bg-app-surface px-1 py-0.2 rounded">
                +{item.tags.length - 2}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Hover Action Controls & Extended Metadata */}
      <div 
        className="absolute inset-0 z-20 flex flex-col justify-between p-4 opacity-0 group-hover:opacity-100 transition-opacity duration-300 backdrop-blur-[2px]"
        style={{ backgroundColor: 'var(--card-hover-overlay)', color: 'var(--app-text)' }}
      >
        <div className="space-y-2">
          <h4 className="font-extrabold text-xs sm:text-sm text-app-text line-clamp-2 leading-tight">
            {displayTitle}
          </h4>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-app-text-muted">
            {displayYear && <span>{displayYear}</span>}
            {displayYear && (displayResolution || displayLanguage) && <span>•</span>}
            {displayResolution && (
              <span className="bg-app-surface text-app-text-secondary border border-app-border px-1 rounded uppercase text-[9px]">
                {displayResolution}
              </span>
            )}
            {displayResolution && displayLanguage && <span>•</span>}
            {displayLanguage && (
              <span className="text-accent">{displayLanguage}</span>
            )}
          </div>
          {displayDuration && (
            <div className="text-[10px] text-app-text-muted font-semibold">{displayDuration}</div>
          )}
        </div>

        <div className="flex items-center justify-between mt-auto">
          <button
            onClick={(e) => {
              e.stopPropagation();
              playVideo(item);
            }}
            className="flex items-center justify-center gap-1 px-3 py-1.5 rounded-xl bg-accent hover:bg-accent-hover text-white font-bold text-[10px] sm:text-xs shadow-lg shadow-accent active:scale-95 transition-all"
            title={isStudyProfile ? 'Start Lesson' : 'Play Video'}
          >
            <Play className="w-3 h-3 fill-white" />
            <span>{isStudyProfile ? 'LEARN' : 'PLAY'}</span>
          </button>

          <div className="flex items-center gap-1">
            {onQuickTag && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onQuickTag(e, item);
                }}
                className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 active:scale-95 transition-all"
                title="Manage Tags"
              >
                <Tag className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={(e) => {
                e.stopPropagation();
                onSelect(item);
              }}
              className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 active:scale-95 transition-all"
              title="More Details"
            >
              <Info className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(item.id);
              }}
              className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-805 text-zinc-400 hover:text-red-505 border border-zinc-800 active:scale-95 transition-all"
              title={isFavorite ? 'Remove Favorite' : 'Add Favorite'}
            >
              <Heart className={`w-3.5 h-3.5 ${isFavorite ? 'fill-red-600 text-red-600' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Red Accent Bar / Playback Progress Bar */}
      <div
        className={`absolute bottom-0 left-0 right-0 h-1 transition-all duration-300 z-30 ${isWatched || isFocused || isHovered
            ? 'bg-accent shadow-lg shadow-accent'
            : progressRatio > 0
              ? 'bg-accent'
              : 'bg-zinc-800 group-hover:bg-accent'
          }`}
        style={progressRatio > 0 && !isWatched ? { width: `${progressRatio}%` } : undefined}
      />
    </div>
  );
}

export type { MediaCardProps };

