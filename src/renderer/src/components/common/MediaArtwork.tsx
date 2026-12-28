import { useState, useEffect, useRef } from 'react';
import { Film, Tv, Music, BookOpen, GraduationCap, Sparkles, Layers } from 'lucide-react';
import { formatDisplayTitle } from '../../../../shared/displayTitle';
import { useProfileStore } from '../../stores/useProfileStore';
import { getProfileConfig } from '../../config/profileConfig';

export interface MediaArtworkProps {
  src?: string | null;
  title?: string | null;
  fileName?: string | null;
  mediaType?: string | null;
  type?: string | null;
  year?: string | number | null;
  resolution?: string | null;
  className?: string;
  aspectRatio?: 'poster' | 'video' | 'square' | 'fill';
  showBadges?: boolean;
  alt?: string;
  compact?: boolean;
  onImageError?: () => void;
}

export function getFormattedMediaUrl(pathVal?: string | null): string | null {
  if (!pathVal) return null;
  if (
    pathVal.startsWith('http://') || 
    pathVal.startsWith('https://') || 
    pathVal.startsWith('data:') || 
    pathVal.startsWith('media:')
  ) {
    return pathVal;
  }
  return `media://artwork/?path=${encodeURIComponent(pathVal)}`;
}

export default function MediaArtwork({
  src,
  title,
  fileName,
  mediaType,
  type = 'MOVIE',
  year: _year,
  resolution: _resolution,
  className = '',
  aspectRatio = 'poster',
  showBadges: _showBadges = false,
  alt,
  compact = false,
  onImageError
}: MediaArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const activeProfile = useProfileStore((state) => state.activeProfile);
  const profileConfig = getProfileConfig(activeProfile);

  const formattedUrl = getFormattedMediaUrl(src);
  const displayTitle = formatDisplayTitle(title, { fileName });

  const normalizedType = (mediaType || type || 'MOVIE').toUpperCase();

  // Reset error/loaded state safely without stranding synchronously cached images at opacity-0
  useEffect(() => {
    setImgFailed(false);
    const el = imgRef.current;
    setImgLoaded(Boolean(el && el.complete && el.naturalWidth > 0));
  }, [formattedUrl]);

  // Determine profile-aware placeholder theme styling & icons
  const getTheme = () => {
    // 1. Priority 1: Check Active Profile configuration
    if (profileConfig.branding.type === 'education') {
      return {
        bg: 'bg-gradient-to-tr from-zinc-950 via-emerald-955/35 to-zinc-950',
        accentColor: 'text-emerald-400',
        containerBg: 'bg-emerald-600/10 border-emerald-500/30',
        glow: 'shadow-emerald-950/50',
        Icon: GraduationCap,
        label: 'COURSE'
      };
    }

    if (profileConfig.branding.type === 'kids') {
      return {
        bg: 'bg-gradient-to-tr from-zinc-950 via-amber-955/35 to-zinc-950',
        accentColor: 'text-amber-400',
        containerBg: 'bg-amber-600/10 border-amber-500/30',
        glow: 'shadow-amber-950/50',
        Icon: Sparkles,
        label: 'KIDS'
      };
    }

    // 2. Priority 2: Fallback to Content Type (for Entertainment / Default profiles)
    switch (normalizedType) {
      case 'TV_SHOW':
      case 'TV':
      case 'SHOW':
      case 'SERIES':
      case 'EPISODE':
      case 'TVSHOWS':
        return {
          bg: 'bg-gradient-to-tr from-zinc-950 via-blue-955/35 to-zinc-950',
          accentColor: 'text-blue-400',
          containerBg: 'bg-blue-600/10 border-blue-500/30',
          glow: 'shadow-blue-950/50',
          Icon: Tv,
          label: 'TV SHOW'
        };
      case 'MUSIC_VIDEO':
      case 'MUSIC_VIDEOS':
      case 'MUSIC':
      case 'AUDIO':
      case 'SONG':
        return {
          bg: 'bg-gradient-to-tr from-zinc-950 via-purple-955/35 to-zinc-950',
          accentColor: 'text-purple-400',
          containerBg: 'bg-purple-600/10 border-purple-500/30',
          glow: 'shadow-purple-950/50',
          Icon: Music,
          label: 'MUSIC'
        };
      case 'COURSE':
      case 'TUTORIAL':
      case 'LEARNING':
      case 'COURSES':
        return {
          bg: 'bg-gradient-to-tr from-zinc-950 via-emerald-955/35 to-zinc-950',
          accentColor: 'text-emerald-400',
          containerBg: 'bg-emerald-600/10 border-emerald-500/30',
          glow: 'shadow-emerald-950/50',
          Icon: BookOpen,
          label: 'COURSE'
        };
      case 'COLLECTION':
      case 'PLAYLIST':
      case 'MIXED':
        return {
          bg: 'bg-gradient-to-tr from-zinc-950 via-indigo-955/35 to-zinc-950',
          accentColor: 'text-indigo-400',
          containerBg: 'bg-indigo-600/10 border-indigo-500/30',
          glow: 'shadow-indigo-950/50',
          Icon: Layers,
          label: 'COLLECTION'
        };
      case 'MOVIE':
      case 'FILM':
      default:
        return {
          bg: 'bg-gradient-to-tr from-zinc-950 via-red-955/35 to-zinc-950',
          accentColor: 'text-red-500',
          containerBg: 'bg-red-600/10 border-red-500/30',
          glow: 'shadow-red-950/50',
          Icon: Film,
          label: 'MOVIE'
        };
    }
  };

  const theme = getTheme();
  const IconComponent = theme.Icon;

  const aspectClass = 
    aspectRatio === 'poster' ? 'aspect-[2/3]' :
    aspectRatio === 'video' ? 'aspect-video' :
    aspectRatio === 'square' ? 'aspect-square' : 'w-full h-full';

  return (
    <div className={`relative overflow-hidden bg-zinc-950 select-none ${aspectClass} ${className}`}>
      {/* REAL THUMBNAIL (Displayed if available and not failed) */}
      {formattedUrl && !imgFailed ? (
        <div className="absolute inset-0">
          <img
            key={formattedUrl}
            ref={imgRef}
            src={formattedUrl}
            alt={alt || displayTitle}
            onLoad={() => setImgLoaded(true)}
            onError={() => {
              setImgFailed(true);
              onImageError?.();
            }}
            className={`w-full h-full object-cover transition-opacity duration-300 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
            loading="eager"
          />
          {/* Subtle gradient vignette over real poster */}
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent opacity-60 pointer-events-none" />
        </div>
      ) : null}

      {/* UNIFIED PROFILE-AWARE PLACEHOLDER (Rendered ONLY if thumbnail is missing or failed) */}
      {(!formattedUrl || imgFailed) && (
        <div className={`absolute inset-0 flex flex-col items-center justify-center ${compact ? 'p-1' : 'p-4'} border border-zinc-850/60 shadow-inner ${theme.bg}`}>
          {/* Centered Placeholder Icon */}
          <div className={`${compact ? 'w-8 h-8 rounded-lg' : 'w-14 h-14 rounded-2xl'} border flex items-center justify-center shadow-2xl backdrop-blur-sm transition-transform duration-300 group-hover:scale-110 ${theme.containerBg} ${theme.accentColor} ${theme.glow}`}>
            <IconComponent className={`${compact ? 'w-4 h-4' : 'w-7 h-7'} stroke-[1.8]`} />
          </div>
        </div>
      )}
    </div>
  );
}
